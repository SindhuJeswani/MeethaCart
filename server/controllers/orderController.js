import { Order } from '../models/Order.js';
import { Cart } from '../models/Cart.js';
import { Item } from '../models/Item.js';
import {
  ORDER_STATUS,
  ORDER_LIFECYCLE,
  NEXT_ORDER_STATUS,
  PAYMENT_METHOD,
  PAYMENT_STATUS
} from '../config/orderConstants.js';
import { getOrCreateWallet, debitWallet, creditWallet, undoDebit } from '../services/walletService.js';
import { allOrNothing, UserFacingError } from '../utils/allOrNothing.js';
import { createNotification } from '../services/notificationService.js';

/**
 * Generate unique human-readable order number
 */
const generateOrderNumber = () => {
  const timestamp = Date.now().toString().slice(-4);
  const random = Math.floor(1000 + Math.random() * 9000);
  return `MC-${timestamp}-${random}`;
};

/**
 * Moves an order to its next status, but only if nobody else has moved it in the meantime.
 * This is what keeps a double click from paying or refunding twice.
 */
const moveOrder = async (order, { to, note, set = {}, conflict }, onUndo) => {
  const { status, paymentStatus, rejectionReason, statusHistory } = order.toObject();
  const moved = await Order.findOneAndUpdate(
    { _id: order._id, status },
    {
      $set: { ...set, status: to },
      $push: { statusHistory: { status: to, timestamp: new Date(), note } }
    },
    { new: true }
  );
  if (!moved) throw new UserFacingError(conflict);
  onUndo(() =>
    Order.updateOne({ _id: order._id }, { $set: { status, paymentStatus, rejectionReason, statusHistory } })
  );
  return moved;
};

/** Sends the SRS message for expected problems, and the general one when something broke. */
const sendOrderError = (res, error, fallback) => {
  if (error instanceof UserFacingError) {
    return res.status(error.status).json({ success: false, message: error.message });
  }
  console.error('[Order Error]:', error);
  return res.status(500).json({ success: false, message: fallback });
};

/**
 * @desc    Place order from current buyer's cart (One separate order per seller)
 * @route   POST /api/orders
 * @access  Protected (Buyer)
 */
export const createOrder = async (req, res) => {
  try {
    const { deliveryAddress, contactNumber, note, paymentMethod } = req.body;

    // Validate delivery details
    if (!deliveryAddress || !deliveryAddress.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a delivery address'
      });
    }

    if (!contactNumber || !contactNumber.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a contact number'
      });
    }

    // Payment method validation: COD or Demo Wallet
    const normalizedMethod = (paymentMethod || PAYMENT_METHOD.COD).toString().trim().toLowerCase();
    let resolvedPaymentMethod;
    if (normalizedMethod === 'cod') {
      resolvedPaymentMethod = PAYMENT_METHOD.COD;
    } else if (normalizedMethod === 'wallet') {
      resolvedPaymentMethod = PAYMENT_METHOD.WALLET;
    } else {
      return res.status(400).json({
        success: false,
        message: 'Invalid payment method. Choose Cash on Delivery (COD) or Demo Wallet.'
      });
    }

    // Retrieve buyer's cart
    const cart = await Cart.findOne({ buyer: req.user._id }).populate({
      path: 'items.item',
      populate: { path: 'seller', select: 'name bakeryName sellerStatus' }
    });

    if (!cart || !cart.items || cart.items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Your cart is empty'
      });
    }

    const requestedByItem = new Map();
    for (const entry of cart.items) {
      const itemId = entry.item?._id?.toString();
      if (itemId) {
        requestedByItem.set(itemId, (requestedByItem.get(itemId) || 0) + entry.quantity);
      }
    }

    // Re-check live item, stock, approval and seller status before checkout.
    for (const entry of cart.items) {
      const liveItem = entry.item
        ? await Item.findById(entry.item._id).populate('seller')
        : null;
      let unavailableReason = '';

      if (!liveItem) {
        unavailableReason = 'no longer exists';
      } else if (liveItem.approvalStatus !== 'Approved') {
        unavailableReason = 'is not approved';
      } else if (liveItem.seller?.isBlocked || liveItem.seller?.sellerStatus !== 'approved') {
        unavailableReason = 'is from a seller who is blocked or not approved';
      } else if (!liveItem.isAvailable) {
        unavailableReason = 'is marked unavailable';
      } else if (!Number.isFinite(liveItem.stock) || liveItem.stock < requestedByItem.get(liveItem._id.toString())) {
        unavailableReason = 'does not have enough stock';
      }

      if (unavailableReason) {
        return res.status(400).json({
          success: false,
          message: 'An item in your cart is no longer available'
        });
      }
    }

    // Group cart items by seller: ONE SEPARATE ORDER PER SELLER
    const itemsBySeller = new Map();

    for (const entry of cart.items) {
      const sellerId = entry.item.seller?._id
        ? entry.item.seller._id.toString()
        : entry.item.seller.toString();

      if (!itemsBySeller.has(sellerId)) {
        itemsBySeller.set(sellerId, []);
      }

      itemsBySeller.get(sellerId).push({
        item: entry.item._id,
        name: entry.item.title,
        selectedSize: entry.selectedSize || null,
        selectedFlavor: entry.selectedFlavor || null,
        quantity: entry.quantity,
        price: entry.price,
        customizationNote: entry.customizationNote || ''
      });
    }

    const sellerEntries = [];
    let grandTotal = 0;
    for (const [sellerId, sellerItems] of itemsBySeller.entries()) {
      const totalAmount = sellerItems.reduce(
        (sum, item) => sum + item.price * item.quantity,
        0
      );
      grandTotal += totalAmount;
      sellerEntries.push({
        sellerId,
        sellerItems,
        totalAmount,
        orderNumber: generateOrderNumber()
      });
    }

    if (resolvedPaymentMethod === PAYMENT_METHOD.WALLET) {
      const buyerWallet = await getOrCreateWallet(req.user._id);
      if (buyerWallet.balance < grandTotal) {
        return res.status(400).json({
          success: false,
          message: 'Insufficient wallet balance'
        });
      }
    }

    const createdOrders = await allOrNothing(async (onUndo) => {
      // Take the cart first, so pressing "Place Order" twice cannot order it twice.
      const takenCart = await Cart.findOneAndUpdate(
        { _id: cart._id, updatedAt: cart.updatedAt },
        { $set: { items: [] } }
      );
      if (!takenCart) {
        throw new UserFacingError('Your cart has just changed or was already ordered. Please check My Orders.', 409);
      }
      onUndo(() =>
        Cart.updateOne({ _id: cart._id }, { $push: { items: { $each: takenCart.items, $position: 0 } } })
      );

      // Reserve the stock only while there is enough left.
      for (const [itemId, quantity] of requestedByItem) {
        const reserved = await Item.updateOne(
          { _id: itemId, isAvailable: true, stock: { $gte: quantity } },
          { $inc: { stock: -quantity } }
        );
        if (!reserved.modifiedCount) {
          throw new UserFacingError('An item in your cart is no longer available');
        }
        onUndo(() => Item.updateOne({ _id: itemId }, { $inc: { stock: quantity } }));
      }

      const orders = [];
      for (const { sellerId, sellerItems, totalAmount, orderNumber } of sellerEntries) {
        const paidByWallet = resolvedPaymentMethod === PAYMENT_METHOD.WALLET;

        if (paidByWallet) {
          const payment = await debitWallet({
            userId: req.user._id,
            amount: totalAmount,
            description: `Order Payment #${orderNumber}`,
            method: 'Demo Wallet',
            orderNumber
          });
          if (!payment) throw new UserFacingError('Insufficient wallet balance');
          onUndo(() => undoDebit({ userId: req.user._id, transaction: payment.transaction }));
        }

        const order = await Order.create({
          orderNumber,
          buyer: req.user._id,
          seller: sellerId,
          items: sellerItems,
          totalAmount,
          deliveryAddress: deliveryAddress.trim(),
          contactNumber: contactNumber.trim(),
          note: note ? note.trim() : '',
          paymentMethod: resolvedPaymentMethod,
          paymentStatus: paidByWallet ? PAYMENT_STATUS.COLLECTED : PAYMENT_STATUS.PENDING,
          status: ORDER_STATUS.PLACED,
          statusHistory: [
            {
              status: ORDER_STATUS.PLACED,
              timestamp: new Date(),
              note: paidByWallet ? 'Order placed and paid via Demo Wallet' : 'Order placed by buyer'
            }
          ],
          rejectionReason: null
        });
        onUndo(() => Order.deleteOne({ _id: order._id }));
        orders.push(order);
      }
      return orders;
    });

    // Populate seller info for immediate confirmation view
    const populatedOrders = await Order.find({
      _id: { $in: createdOrders.map((o) => o._id) }
    })
      .populate('seller', 'name bakeryName phone address')
      .populate('buyer', 'name email phone');

    for (const o of populatedOrders) {
      await createNotification({
        recipient: o.seller?._id || o.seller,
        type: 'order_update',
        title: `New Order #${o.orderNumber}`,
        message: `You received a new order worth Rs. ${o.totalAmount.toLocaleString()} (${o.paymentMethod}).`,
        link: '/seller/orders'
      });
    }

    return res.status(201).json({
      success: true,
      message: 'Order(s) placed successfully.',
      orders: populatedOrders,
      orderCount: populatedOrders.length
    });
  } catch (error) {
    return sendOrderError(res, error, 'Server error. Order was not placed.');
  }
};

/**
 * @desc    Get order details / tracking by ID (Owner buyer only)
 * @route   GET /api/orders/:id
 * @access  Protected
 */
export const getOrderById = async (req, res) => {
  try {
    const { id } = req.params;

    let query = {};
    if (id.match(/^[0-9a-fA-F]{24}$/)) {
      query._id = id;
    } else {
      query.orderNumber = id;
    }

    const order = await Order.findOne(query)
      .populate('seller', 'name bakeryName phone address')
      .populate('buyer', 'name email phone address');

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    // Order tracking is private to the buyer who placed the order.
    const isOwnerBuyer = order.buyer?._id?.toString() === req.user._id.toString();

    if (!isOwnerBuyer) {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized access. You do not have permission to view this order.'
      });
    }

    return res.status(200).json({
      success: true,
      order
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error. Unable to load order.'
    });
  }
};

/**
 * @desc    Get seller's own incoming orders
 * @route   GET /api/orders/seller/my-orders
 * @access  Protected (Seller, Admin)
 */
export const getSellerOrders = async (req, res) => {
  try {
    const sellerId =
      req.user.role === 'admin' && req.query.sellerId
        ? req.query.sellerId
        : req.user._id;

    const orders = await Order.find({ seller: sellerId })
      .populate('buyer', 'name email phone')
      .populate('seller', 'name bakeryName phone')
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: orders.length,
      orders
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error. Unable to load seller orders.'
    });
  }
};

/**
 * @desc    Accept order with status 'Placed' (Placed -> Accepted)
 * @route   PATCH /api/orders/:id/accept
 * @access  Protected (Seller, Admin)
 */
export const acceptOrder = async (req, res) => {
  try {
    const { id } = req.params;

    let order = await Order.findById(id);
    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    // Verify ownership
    if (order.seller.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You can only manage orders for your own bakery.'
      });
    }

    // If order was already processed
    if (order.status !== ORDER_STATUS.PLACED) {
      return res.status(400).json({
        success: false,
        message: 'This order has already been processed'
      });
    }

    order = await allOrNothing((onUndo) =>
      moveOrder(
        order,
        {
          to: ORDER_STATUS.ACCEPTED,
          note: 'Order accepted by baker',
          conflict: 'This order has already been processed'
        },
        onUndo
      )
    );

    await order.populate('buyer', 'name email phone');
    await order.populate('seller', 'name bakeryName phone');

    await createNotification({
      recipient: order.buyer?._id || order.buyer,
      type: 'order_update',
      title: `Order #${order.orderNumber} Accepted`,
      message: `${order.seller?.bakeryName || order.seller?.name || 'The baker'} accepted your order.`,
      link: `/orders/${order._id}`
    });

    return res.status(200).json({
      success: true,
      message: 'Order accepted successfully.',
      order
    });
  } catch (error) {
    return sendOrderError(res, error, 'Server error. Order was not accepted.');
  }
};

/**
 * @desc    Reject order with status 'Placed' (Placed -> Rejected, reason required)
 * @route   PATCH /api/orders/:id/reject
 * @access  Protected (Seller, Admin)
 */
export const rejectOrder = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    if (!reason || !reason.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a reason for rejection'
      });
    }

    let order = await Order.findById(id);
    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    // Verify ownership
    if (order.seller.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You can only manage orders for your own bakery.'
      });
    }

    // If order was already processed
    if (order.status !== ORDER_STATUS.PLACED) {
      return res.status(400).json({
        success: false,
        message: 'This order has already been processed'
      });
    }

    const refundDue =
      order.paymentMethod === PAYMENT_METHOD.WALLET && order.paymentStatus === PAYMENT_STATUS.COLLECTED;

    order = await allOrNothing(async (onUndo) => {
      const rejected = await moveOrder(
        order,
        {
          to: ORDER_STATUS.REJECTED,
          note: reason.trim(),
          set: {
            rejectionReason: reason.trim(),
            ...(refundDue && { paymentStatus: PAYMENT_STATUS.REFUNDED })
          },
          conflict: 'This order has already been processed'
        },
        onUndo
      );

      // Put the items back on sale. Custom orders have no catalog item to restock.
      for (const { item, quantity } of rejected.items) {
        if (!item) continue;
        await Item.updateOne({ _id: item }, { $inc: { stock: quantity } });
        onUndo(() => Item.updateOne({ _id: item }, { $inc: { stock: -quantity } }));
      }

      if (refundDue) {
        await creditWallet({
          userId: rejected.buyer,
          amount: rejected.totalAmount,
          type: 'refund',
          description: `Order Refund #${rejected.orderNumber} (Rejected)`,
          method: 'Order Refund',
          orderId: rejected._id,
          orderNumber: rejected.orderNumber
        });
      }
      return rejected;
    });

    await order.populate('buyer', 'name email phone');
    await order.populate('seller', 'name bakeryName phone');

    await createNotification({
      recipient: order.buyer?._id || order.buyer,
      type: 'order_update',
      title: `Order #${order.orderNumber} Rejected`,
      message: `Your order was rejected: "${order.rejectionReason}".${
        order.paymentStatus === PAYMENT_STATUS.REFUNDED ? ' Funds have been refunded to your demo wallet.' : ''
      }`,
      link: `/orders/${order._id}`
    });

    return res.status(200).json({
      success: true,
      message: 'Order rejected.',
      order
    });
  } catch (error) {
    return sendOrderError(res, error, 'Server error. Order was not rejected.');
  }
};

/**
 * @desc    Get order history for authenticated buyer (M6 Order History)
 * @route   GET /api/orders/my-orders
 * @access  Protected (Buyer)
 */
export const getBuyerOrders = async (req, res) => {
  try {
    const { status, page, limit } = req.query;
    const query = { buyer: req.user._id };

    if (status && status !== 'all') {
      if (status === 'active') {
        query.status = { $in: [ORDER_STATUS.PLACED, ORDER_STATUS.ACCEPTED, ORDER_STATUS.PREPARING, ORDER_STATUS.READY] };
      } else if (status === 'completed') {
        query.status = ORDER_STATUS.COMPLETED;
      } else if (status === 'rejected') {
        query.status = ORDER_STATUS.REJECTED;
      } else {
        query.status = status;
      }
    }

    const totalOrders = await Order.countDocuments(query);

    let queryBuilder = Order.find(query)
      .populate('seller', 'name bakeryName phone address')
      .sort({ createdAt: -1 });

    if (page && limit) {
      const pageNum = Math.max(1, parseInt(page, 10) || 1);
      const limitNum = Math.max(1, parseInt(limit, 10) || 10);
      queryBuilder = queryBuilder.skip((pageNum - 1) * limitNum).limit(limitNum);
    }

    const orders = await queryBuilder;

    return res.status(200).json({
      success: true,
      count: orders.length,
      totalOrders,
      orders
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Unable to load orders. Please try again.'
    });
  }
};

/**
 * @desc    Advance order status to next sequential step only
 *          Placed -> Accepted -> Preparing -> Ready -> Completed
 * @route   PATCH /api/orders/:id/status
 * @access  Protected (Seller, Admin)
 */
export const updateOrderStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { nextStatus } = req.body;

    let order = await Order.findById(id);
    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    // Verify ownership
    if (order.seller.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You can only manage orders for your own bakery.'
      });
    }

    // If order is completed, rejected, or still in placed state (must use Accept/Reject)
    if (
      order.status === ORDER_STATUS.COMPLETED ||
      order.status === ORDER_STATUS.REJECTED ||
      order.status === ORDER_STATUS.PLACED
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid status change. Please follow the order steps'
      });
    }

    // The allowed next status according to strict lifecycle
    const expectedNext = NEXT_ORDER_STATUS[order.status];

    // Determine target next status (use explicit nextStatus or default to expected next)
    const targetStatus = nextStatus || expectedNext;

    if (!expectedNext || targetStatus !== expectedNext) {
      return res.status(400).json({
        success: false,
        message: 'Invalid status change. Please follow the order steps'
      });
    }

    const isCompleted = targetStatus === ORDER_STATUS.COMPLETED;

    order = await allOrNothing(async (onUndo) => {
      const moved = await moveOrder(
        order,
        {
          to: targetStatus,
          note: `Status updated to ${targetStatus}`,
          set: isCompleted ? { paymentStatus: PAYMENT_STATUS.COLLECTED } : {},
          conflict: 'Invalid status change. Please follow the order steps'
        },
        onUndo
      );

      // A completed wallet order pays the seller; Cash on Delivery is simply marked as collected.
      if (isCompleted && moved.paymentMethod === PAYMENT_METHOD.WALLET) {
        await creditWallet({
          userId: moved.seller,
          amount: moved.totalAmount,
          type: 'credit',
          description: `Order Earnings #${moved.orderNumber}`,
          method: 'Order Payout',
          orderId: moved._id,
          orderNumber: moved.orderNumber
        });
      }
      return moved;
    });

    await order.populate('buyer', 'name email phone');
    await order.populate('seller', 'name bakeryName phone');

    await createNotification({
      recipient: order.buyer?._id || order.buyer,
      type: 'order_update',
      title: `Order #${order.orderNumber} · ${targetStatus}`,
      message: `Your order status is now ${targetStatus}.`,
      link: `/orders/${order._id}`
    });

    return res.status(200).json({
      success: true,
      message: `Order status updated to ${targetStatus}.`,
      order
    });
  } catch (error) {
    return sendOrderError(res, error, 'Server error. Status was not updated.');
  }
};
