import { CustomRequest } from '../models/CustomRequest.js';
import { Bid } from '../models/Bid.js';
import { Order } from '../models/Order.js';
import { User } from '../models/User.js';
import { ORDER_STATUS, PAYMENT_METHOD, PAYMENT_STATUS } from '../config/orderConstants.js';
import { getOrCreateWallet, debitWallet } from '../services/walletService.js';
import { createNotification, notifyMany } from '../services/notificationService.js';

const generateOrderNumber = () => {
  const timestamp = Date.now().toString().slice(-4);
  const random = Math.floor(1000 + Math.random() * 9000);
  return `MC-${timestamp}-${random}`;
};

/**
 * Automatically close any open requests whose bidding deadline has passed (SRS 4.24 Req 6)
 */
export const closeExpiredRequests = async () => {
  await CustomRequest.updateMany(
    {
      status: 'Open',
      biddingDeadline: { $lt: new Date() }
    },
    { $set: { status: 'Closed' } }
  );
};

/**
 * @desc    Post a new custom order request (Buyer)
 * @route   POST /api/custom-requests
 * @access  Protected (Buyer)
 */
export const createCustomRequest = async (req, res) => {
  try {
    const {
      title,
      description,
      occasion,
      size,
      flavor,
      budget,
      requiredDate,
      biddingDeadline
    } = req.body;

    if (!title?.trim() || !description?.trim() || !occasion?.trim() || !size?.trim() || !flavor?.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Please fill in all required fields (title, description, occasion, size, flavor).'
      });
    }

    const numericBudget = Number(budget);
    if (!Number.isFinite(numericBudget) || numericBudget <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Budget must be a positive number'
      });
    }

    const reqDate = new Date(requiredDate);
    const deadlineDate = new Date(biddingDeadline);
    const now = new Date();

    if (Number.isNaN(reqDate.getTime()) || reqDate <= now) {
      return res.status(400).json({
        success: false,
        message: 'Required date must be a future date'
      });
    }

    if (Number.isNaN(deadlineDate.getTime()) || deadlineDate <= now) {
      return res.status(400).json({
        success: false,
        message: 'Deadline must be a future date'
      });
    }

    if (deadlineDate > reqDate) {
      return res.status(400).json({
        success: false,
        message: 'Bidding deadline must be before the required delivery date'
      });
    }

    const referenceImages = Array.isArray(req.files)
      ? req.files.map((f) => `/uploads/${f.filename}`)
      : [];

    const customRequest = await CustomRequest.create({
      buyer: req.user._id,
      title: title.trim(),
      description: description.trim(),
      occasion: occasion.trim(),
      size: size.trim(),
      flavor: flavor.trim(),
      budget: Math.round(numericBudget),
      requiredDate: reqDate,
      biddingDeadline: deadlineDate,
      referenceImages,
      status: 'Open'
    });

    // Notify approved sellers about the new open custom request
    const approvedSellers = await User.find({
      role: 'seller',
      sellerStatus: 'approved',
      isBlocked: { $ne: true }
    }).select('_id');

    await notifyMany(
      approvedSellers.map((s) => s._id),
      {
        type: 'new_request',
        title: `New Custom Request: ${customRequest.title}`,
        message: `Budget Rs. ${customRequest.budget.toLocaleString()} · Occasion: ${customRequest.occasion}`,
        link: '/seller/custom-requests'
      }
    );

    return res.status(201).json({
      success: true,
      message: 'Custom order request posted successfully.',
      request: customRequest
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error. Request was not posted.'
    });
  }
};

/**
 * @desc    Get buyer's own custom requests with their bids
 * @route   GET /api/custom-requests/my-requests
 * @access  Protected (Buyer)
 */
export const getMyCustomRequests = async (req, res) => {
  try {
    await closeExpiredRequests();

    const requests = await CustomRequest.find({
      buyer: req.user._id,
      status: { $ne: 'Removed' }
    })
      .populate('convertedOrder', 'orderNumber status paymentMethod paymentStatus')
      .sort({ createdAt: -1 })
      .lean();

    const requestIds = requests.map((r) => r._id);
    const bids = await Bid.find({
      request: { $in: requestIds },
      status: { $nin: ['Withdrawn', 'Removed'] }
    })
      .populate('seller', 'name bakeryName address phone')
      .sort({ createdAt: -1 })
      .lean();

    const bidsByReq = new Map();
    for (const b of bids) {
      const key = b.request.toString();
      if (!bidsByReq.has(key)) bidsByReq.set(key, []);
      bidsByReq.get(key).push(b);
    }

    const enriched = requests.map((r) => ({
      ...r,
      bids: bidsByReq.get(r._id.toString()) || []
    }));

    return res.status(200).json({
      success: true,
      requests: enriched
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Unable to load custom requests.'
    });
  }
};

/**
 * @desc    Edit an open custom request (Buyer owner)
 * @route   PATCH /api/custom-requests/:id
 * @access  Protected (Buyer)
 */
export const updateCustomRequest = async (req, res) => {
  try {
    await closeExpiredRequests();

    const request = await CustomRequest.findById(req.params.id);
    if (!request || request.status === 'Removed') {
      return res.status(404).json({ success: false, message: 'Custom request not found.' });
    }

    if (request.buyer.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Forbidden.' });
    }

    if (request.status !== 'Open') {
      return res.status(400).json({ success: false, message: 'Only open requests can be edited.' });
    }

    const { title, description, occasion, size, flavor, budget, requiredDate, biddingDeadline } = req.body;
    if (title !== undefined) request.title = title.trim();
    if (description !== undefined) request.description = description.trim();
    if (occasion !== undefined) request.occasion = occasion.trim();
    if (size !== undefined) request.size = size.trim();
    if (flavor !== undefined) request.flavor = flavor.trim();

    if (budget !== undefined) {
      const num = Number(budget);
      if (!Number.isFinite(num) || num <= 0) {
        return res.status(400).json({ success: false, message: 'Budget must be a positive number' });
      }
      request.budget = Math.round(num);
    }

    if (requiredDate !== undefined) {
      const d = new Date(requiredDate);
      if (Number.isNaN(d.getTime()) || d <= new Date()) {
        return res.status(400).json({ success: false, message: 'Required date must be a future date' });
      }
      request.requiredDate = d;
    }

    if (biddingDeadline !== undefined) {
      const d = new Date(biddingDeadline);
      if (Number.isNaN(d.getTime()) || d <= new Date()) {
        return res.status(400).json({ success: false, message: 'Deadline must be a future date' });
      }
      request.biddingDeadline = d;
    }

    await request.save();
    return res.status(200).json({
      success: true,
      message: 'Custom request updated.',
      request
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error. Request was not updated.'
    });
  }
};

/**
 * @desc    Close an open custom request (Buyer owner)
 * @route   PATCH /api/custom-requests/:id/close
 * @access  Protected (Buyer)
 */
export const closeCustomRequest = async (req, res) => {
  try {
    const request = await CustomRequest.findById(req.params.id);
    if (!request || request.status === 'Removed') {
      return res.status(404).json({ success: false, message: 'Custom request not found.' });
    }
    if (request.buyer.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Forbidden.' });
    }

    request.status = 'Closed';
    await request.save();

    return res.status(200).json({
      success: true,
      message: 'Custom request closed.',
      request
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error. Request was not closed.'
    });
  }
};

/**
 * @desc    Get all open custom requests for approved sellers
 * @route   GET /api/custom-requests/open
 * @access  Protected (Approved Seller)
 */
export const getOpenCustomRequests = async (req, res) => {
  try {
    if (req.user.role === 'seller' && req.user.sellerStatus !== 'approved') {
      return res.status(403).json({
        success: false,
        message: 'Only approved bakers can view and bid on custom requests.'
      });
    }

    await closeExpiredRequests();

    const requests = await CustomRequest.find({
      status: 'Open',
      biddingDeadline: { $gt: new Date() }
    })
      .populate('buyer', 'name address')
      .sort({ createdAt: -1 })
      .lean();

    const requestIds = requests.map((r) => r._id);
    const allBids = await Bid.find({
      request: { $in: requestIds },
      status: { $nin: ['Withdrawn', 'Removed'] }
    }).lean();

    const myBidsByReq = new Map();
    const countByReq = new Map();
    for (const b of allBids) {
      const key = b.request.toString();
      countByReq.set(key, (countByReq.get(key) || 0) + 1);
      if (b.seller.toString() === req.user._id.toString() && b.status === 'Active') {
        myBidsByReq.set(key, b);
      }
    }

    const enriched = requests.map((r) => ({
      ...r,
      bidCount: countByReq.get(r._id.toString()) || 0,
      myActiveBid: myBidsByReq.get(r._id.toString()) || null
    }));

    return res.status(200).json({
      success: true,
      requests: enriched
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Unable to load open custom requests.'
    });
  }
};

/**
 * @desc    Submit a bid on an open custom request (Approved Seller)
 * @route   POST /api/custom-requests/:id/bids
 * @access  Protected (Approved Seller)
 */
export const submitBid = async (req, res) => {
  try {
    if (req.user.role === 'seller' && req.user.sellerStatus !== 'approved') {
      return res.status(403).json({
        success: false,
        message: 'Only approved bakers can submit bids.'
      });
    }

    await closeExpiredRequests();

    const request = await CustomRequest.findById(req.params.id);
    if (!request || request.status === 'Removed') {
      return res.status(404).json({ success: false, message: 'Custom request not found.' });
    }

    if (request.status !== 'Open' || request.biddingDeadline <= new Date()) {
      return res.status(400).json({
        success: false,
        message: 'Bidding for this request is closed'
      });
    }

    const existingActiveBid = await Bid.findOne({
      request: request._id,
      seller: req.user._id,
      status: 'Active'
    });

    if (existingActiveBid) {
      return res.status(400).json({
        success: false,
        message: 'You already have an active bid on this request'
      });
    }

    const { price, deliveryTime, note } = req.body;
    const numericPrice = Number(price);
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Price must be a positive number'
      });
    }

    if (!deliveryTime?.trim() || !note?.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Delivery time and a note are required'
      });
    }

    const images = Array.isArray(req.files)
      ? req.files.map((f) => `/uploads/${f.filename}`)
      : [];

    const bid = await Bid.create({
      request: request._id,
      seller: req.user._id,
      price: Math.round(numericPrice),
      deliveryTime: deliveryTime.trim(),
      note: note.trim(),
      images,
      status: 'Active'
    });

    await createNotification({
      recipient: request.buyer,
      type: 'new_bid',
      title: `New Bid on "${request.title}"`,
      message: `${req.user.bakeryName || req.user.name} placed a bid of Rs. ${bid.price.toLocaleString()} (${bid.deliveryTime}).`,
      link: '/custom-requests'
    });

    return res.status(201).json({
      success: true,
      message: 'Bid submitted successfully.',
      bid
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error. Bid was not submitted.'
    });
  }
};

/**
 * @desc    Withdraw seller's active bid before request is closed
 * @route   DELETE /api/custom-requests/:id/bids/:bidId
 * @access  Protected (Seller)
 */
export const withdrawBid = async (req, res) => {
  try {
    const request = await CustomRequest.findById(req.params.id);
    if (!request || request.status !== 'Open') {
      return res.status(400).json({
        success: false,
        message: 'Cannot withdraw bid after request is closed.'
      });
    }

    const bid = await Bid.findById(req.params.bidId);
    if (!bid || bid.request.toString() !== request._id.toString()) {
      return res.status(404).json({ success: false, message: 'Bid not found.' });
    }

    if (bid.seller.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Forbidden.' });
    }

    if (bid.status !== 'Active') {
      return res.status(400).json({ success: false, message: 'Only active bids can be withdrawn.' });
    }

    bid.status = 'Withdrawn';
    await bid.save();

    return res.status(200).json({
      success: true,
      message: 'Bid withdrawn.'
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error. Bid was not withdrawn.'
    });
  }
};

/**
 * @desc    Accept a bid and convert it into exactly one order (Buyer owner)
 * @route   POST /api/custom-requests/:id/bids/:bidId/accept
 * @access  Protected (Buyer)
 */
export const acceptBid = async (req, res) => {
  try {
    await closeExpiredRequests();

    const { deliveryAddress, contactNumber, note, paymentMethod } = req.body;

    if (!deliveryAddress?.trim() || !contactNumber?.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Please provide delivery address and contact number.'
      });
    }

    const normalizedMethod = (paymentMethod || PAYMENT_METHOD.COD).toString().trim().toLowerCase();
    let resolvedPaymentMethod;
    if (normalizedMethod === 'cod') {
      resolvedPaymentMethod = PAYMENT_METHOD.COD;
    } else if (normalizedMethod === 'wallet') {
      resolvedPaymentMethod = PAYMENT_METHOD.WALLET;
    } else {
      return res.status(400).json({
        success: false,
        message: 'Invalid payment method. Choose COD or Wallet.'
      });
    }

    const request = await CustomRequest.findById(req.params.id);
    if (!request || request.status === 'Removed') {
      return res.status(404).json({ success: false, message: 'Custom request not found.' });
    }

    if (request.buyer.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Forbidden.' });
    }

    if (request.status !== 'Open' || request.acceptedBid) {
      return res.status(400).json({
        success: false,
        message: 'This request is already closed'
      });
    }

    const bid = await Bid.findById(req.params.bidId);
    if (!bid || bid.request.toString() !== request._id.toString() || bid.status !== 'Active') {
      return res.status(404).json({ success: false, message: 'Active bid not found.' });
    }

    const orderNumber = generateOrderNumber();

    if (resolvedPaymentMethod === PAYMENT_METHOD.WALLET) {
      const wallet = await getOrCreateWallet(req.user._id);
      if (wallet.balance < bid.price) {
        return res.status(400).json({
          success: false,
          message: 'Insufficient wallet balance'
        });
      }

      const debitRes = await debitWallet({
        userId: req.user._id,
        amount: bid.price,
        description: `Custom Order Payment #${orderNumber}`,
        method: 'Demo Wallet',
        orderNumber
      });

      if (!debitRes) {
        return res.status(400).json({
          success: false,
          message: 'Insufficient wallet balance'
        });
      }
    }

    const order = await Order.create({
      orderNumber,
      buyer: req.user._id,
      seller: bid.seller,
      items: [
        {
          name: `Custom Order: ${request.title}`,
          selectedSize: request.size,
          selectedFlavor: request.flavor,
          quantity: 1,
          price: bid.price,
          customizationNote: `Occasion: ${request.occasion} · Delivery: ${bid.deliveryTime}`
        }
      ],
      totalAmount: bid.price,
      deliveryAddress: deliveryAddress.trim(),
      contactNumber: contactNumber.trim(),
      note: note ? note.trim() : bid.note,
      paymentMethod: resolvedPaymentMethod,
      paymentStatus:
        resolvedPaymentMethod === PAYMENT_METHOD.WALLET
          ? PAYMENT_STATUS.COLLECTED
          : PAYMENT_STATUS.PENDING,
      status: ORDER_STATUS.PLACED,
      statusHistory: [
        {
          status: ORDER_STATUS.PLACED,
          timestamp: new Date(),
          note: `Converted from custom request bid (${resolvedPaymentMethod})`
        }
      ]
    });

    request.status = 'Closed';
    request.acceptedBid = bid._id;
    request.convertedOrder = order._id;
    await request.save();

    bid.status = 'Accepted';
    await bid.save();

    const otherActiveBids = await Bid.find({
      request: request._id,
      _id: { $ne: bid._id },
      status: 'Active'
    });

    await Bid.updateMany(
      { request: request._id, _id: { $ne: bid._id }, status: 'Active' },
      { $set: { status: 'Not Selected' } }
    );

    // Notify winning seller
    await createNotification({
      recipient: bid.seller,
      type: 'bid_accepted',
      title: `Your Bid Was Accepted! (#${order.orderNumber})`,
      message: `Your bid of Rs. ${bid.price.toLocaleString()} for "${request.title}" was accepted and converted into Order #${order.orderNumber}.`,
      link: '/seller/orders'
    });

    // Notify other bidders
    if (otherActiveBids.length > 0) {
      await notifyMany(
        otherActiveBids.map((b) => b.seller),
        {
          type: 'bid_not_selected',
          title: `Request Closed: "${request.title}"`,
          message: 'Another baker was selected for this custom order request.',
          link: '/seller/custom-requests'
        }
      );
    }

    return res.status(201).json({
      success: true,
      message: 'Bid accepted! Order created.',
      order,
      request
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error. Bid was not accepted.'
    });
  }
};
