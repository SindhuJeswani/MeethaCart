import { CustomRequest } from '../models/CustomRequest.js';
import { Bid } from '../models/Bid.js';
import { Order } from '../models/Order.js';
import { User } from '../models/User.js';
import { ORDER_STATUS } from '../config/orderConstants.js';
import {
  checkWalletCanPay,
  readPaymentMethod,
  readPointsToUse,
  takePayment
} from '../services/paymentService.js';
import { createNotification, notifyMany } from '../services/notificationService.js';
import { closeExpiredRequests, releaseOpenBids } from '../services/customRequestService.js';
import { chatsByRequest } from '../services/chatService.js';
import { getSettings } from '../services/settingsService.js';
import { allOrNothing, UserFacingError } from '../utils/allOrNothing.js';
import { isBlocked } from '../utils/accountStatus.js';

const generateOrderNumber = () => {
  const timestamp = Date.now().toString().slice(-4);
  const random = Math.floor(1000 + Math.random() * 9000);
  return `MC-${timestamp}-${random}`;
};

const DAY = 24 * 60 * 60 * 1000;

const sendRequestError = (res, error, fallback) => {
  if (error instanceof UserFacingError) {
    return res.status(error.status).json({ success: false, message: error.message });
  }
  console.error('[Custom Request Error]:', error);
  return res.status(500).json({ success: false, message: fallback });
};

const REQUIRED_TEXT = {
  title: 'Please enter a title',
  description: 'Please describe your request',
  occasion: 'Please enter the occasion',
  size: 'Please enter the size or number of servings',
  flavor: 'Please enter a flavor'
};

const readText = (field, value) => {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) throw new UserFacingError(REQUIRED_TEXT[field]);
  return text;
};

/** The budget is optional (SRS 4.24); when given it must be a positive number. */
const readBudget = (value) => {
  if (value === undefined || value === null || String(value).trim() === '') return null;
  const amount = Math.round(Number(value));
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new UserFacingError('Budget must be a positive number');
  }
  return amount;
};

const readFutureDate = (value, message) => {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime()) || date <= new Date()) throw new UserFacingError(message);
  return date;
};

const checkDateOrder = (biddingDeadline, requiredDate) => {
  if (biddingDeadline > requiredDate) {
    throw new UserFacingError('Bidding deadline must be before the required delivery date');
  }
};

/**
 * @desc    Post a new custom order request (Buyer)
 * @route   POST /api/custom-requests
 * @access  Protected (Buyer)
 */
export const createCustomRequest = async (req, res) => {
  try {
    const { body } = req;
    const text = Object.fromEntries(
      Object.keys(REQUIRED_TEXT).map((field) => [field, readText(field, body[field])])
    );
    const budget = readBudget(body.budget);
    const requiredDate = readFutureDate(body.requiredDate, 'Required date must be a future date');

    // Without a deadline the admin's default bidding period applies (SRS 4.34).
    let biddingDeadline;
    if (body.biddingDeadline) {
      biddingDeadline = readFutureDate(body.biddingDeadline, 'Deadline must be a future date');
    } else {
      const { defaultBiddingDays } = await getSettings();
      biddingDeadline = new Date(Math.min(Date.now() + defaultBiddingDays * DAY, requiredDate.getTime()));
    }
    checkDateOrder(biddingDeadline, requiredDate);

    const referenceImages = Array.isArray(req.files)
      ? req.files.map((f) => `/uploads/${f.filename}`)
      : [];

    const customRequest = await CustomRequest.create({
      buyer: req.user._id,
      ...text,
      budget,
      requiredDate,
      biddingDeadline,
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
        message: [
          customRequest.budget && `Budget Rs. ${customRequest.budget.toLocaleString()}`,
          `Occasion: ${customRequest.occasion}`
        ].filter(Boolean).join(' · '),
        link: '/seller/custom-requests'
      }
    );

    return res.status(201).json({
      success: true,
      message: 'Custom order request posted successfully.',
      request: customRequest
    });
  } catch (error) {
    return sendRequestError(res, error, 'Server error. Request was not posted.');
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

    const chats = await chatsByRequest(req.user, requestIds);
    const enriched = requests.map((r) => ({
      ...r,
      bids: bidsByReq.get(r._id.toString()) || [],
      chats: chats.get(r._id.toString()) || []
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

    const { body } = req;
    for (const field of Object.keys(REQUIRED_TEXT)) {
      if (body[field] !== undefined) request[field] = readText(field, body[field]);
    }
    if (body.budget !== undefined) request.budget = readBudget(body.budget);
    if (body.requiredDate !== undefined) {
      request.requiredDate = readFutureDate(body.requiredDate, 'Required date must be a future date');
    }
    if (body.biddingDeadline !== undefined) {
      request.biddingDeadline = readFutureDate(body.biddingDeadline, 'Deadline must be a future date');
    }
    checkDateOrder(request.biddingDeadline, request.requiredDate);

    await request.save();
    return res.status(200).json({
      success: true,
      message: 'Custom request updated.',
      request
    });
  } catch (error) {
    return sendRequestError(res, error, 'Server error. Request was not updated.');
  }
};

/**
 * @desc    Close an open custom request (Buyer owner)
 * @route   PATCH /api/custom-requests/:id/close
 * @access  Protected (Buyer)
 */
export const closeCustomRequest = async (req, res) => {
  try {
    const existing = await CustomRequest.findById(req.params.id);
    if (!existing || existing.status === 'Removed') {
      return res.status(404).json({ success: false, message: 'Custom request not found.' });
    }
    if (existing.buyer.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Forbidden.' });
    }

    const request = await CustomRequest.findOneAndUpdate(
      { _id: existing._id, status: 'Open' },
      { $set: { status: 'Closed' } },
      { new: true }
    );
    if (!request) {
      return res.status(400).json({ success: false, message: 'This request is already closed' });
    }
    await releaseOpenBids(request, 'The buyer closed this request without choosing a bid.');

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

    const chats = await chatsByRequest(req.user, requestIds);
    const enriched = requests.map((r) => ({
      ...r,
      chatUnread: chats.get(r._id.toString())?.[0].unread || 0,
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

/** The offer of a baker who pressed Accept: the buyer's own budget and date. */
const offerAtBudget = (request, budgetSeen) => {
  if (!request.budget) {
    throw new UserFacingError('This request has no budget. Please place a bid with your price');
  }
  if (Number(budgetSeen) !== request.budget) {
    throw new UserFacingError(
      `The budget is now Rs. ${request.budget.toLocaleString()}. Please check the request again`,
      409
    );
  }
  return {
    price: request.budget,
    deliveryTime: 'By the date you need it',
    note: 'I can make this for your budget',
    acceptsBudget: true
  };
};

/** The offer of a baker who filled in the bid form. */
const offerFromForm = ({ price, deliveryTime, note }) => {
  const amount = Number(price);
  if (!Number.isFinite(amount) || amount <= 0) throw new UserFacingError('Price must be a positive number');
  if (!deliveryTime?.trim() || !note?.trim()) {
    throw new UserFacingError('Delivery time and a note are required');
  }
  return { price: Math.round(amount), deliveryTime: deliveryTime.trim(), note: note.trim() };
};

/**
 * @desc    Bid on an open custom request, or accept it at the buyer's budget (Approved Seller)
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

    const offer =
      String(req.body.acceptsBudget) === 'true'
        ? offerAtBudget(request, req.body.budget)
        : offerFromForm(req.body);

    const images = Array.isArray(req.files)
      ? req.files.map((f) => `/uploads/${f.filename}`)
      : [];

    const bid = await Bid.create({
      request: request._id,
      seller: req.user._id,
      ...offer,
      images,
      status: 'Active'
    });

    const bakery = req.user.bakeryName || req.user.name;
    const amount = `Rs. ${bid.price.toLocaleString()}`;
    await createNotification({
      recipient: request.buyer,
      type: 'new_bid',
      title: bid.acceptsBudget ? `"${request.title}" was accepted` : `New Bid on "${request.title}"`,
      message: bid.acceptsBudget
        ? `${bakery} accepted your request for ${amount}`
        : `${bakery} placed a bid of ${amount} (${bid.deliveryTime}).`,
      link: '/custom-requests'
    });

    return res.status(201).json({
      success: true,
      message: 'Bid submitted successfully.',
      bid
    });
  } catch (error) {
    // The database allows one active bid per seller and request, even when two arrive together.
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: 'You already have an active bid on this request'
      });
    }
    return sendRequestError(res, error, 'Server error. Bid was not submitted.');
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

    const chosenMethod = readPaymentMethod(paymentMethod);
    const pointsToUse = readPointsToUse(req.body.pointsToUse);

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

    const baker = await User.findById(bid.seller);
    if (!baker || isBlocked(baker)) {
      return res.status(400).json({ success: false, message: 'This baker is no longer available' });
    }

    await checkWalletCanPay({
      buyerId: req.user._id,
      total: bid.price,
      paymentMethod: chosenMethod,
      pointsToUse
    });
    const orderNumber = generateOrderNumber();

    const { order, closedRequest } = await allOrNothing(async (onUndo) => {
      // Close the request first: only one acceptance can win, so there is exactly one order.
      const claimed = await CustomRequest.findOneAndUpdate(
        { _id: request._id, status: 'Open', acceptedBid: null },
        { $set: { status: 'Closed', acceptedBid: bid._id } }
      );
      if (!claimed) throw new UserFacingError('This request is already closed');
      onUndo(() =>
        CustomRequest.updateOne(
          { _id: request._id },
          { $set: { status: 'Open', acceptedBid: null, convertedOrder: null } }
        )
      );

      const wonBid = await Bid.findOneAndUpdate(
        { _id: bid._id, status: 'Active' },
        { $set: { status: 'Accepted' } }
      );
      if (!wonBid) throw new UserFacingError('Active bid not found.', 404);
      onUndo(() => Bid.updateOne({ _id: bid._id }, { $set: { status: 'Active' } }));

      const payment = await takePayment(
        {
          buyerId: req.user._id,
          amount: bid.price,
          orderNumber,
          paymentMethod: chosenMethod,
          pointsToUse,
          description: `Custom Order Payment #${orderNumber}`
        },
        onUndo
      );

      const created = await Order.create({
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
            customizationNote: [
              `Occasion: ${request.occasion}`,
              `Delivery: ${bid.deliveryTime}`,
              !bid.acceptsBudget && `Baker: ${bid.note}`
            ]
              .filter(Boolean)
              .join(' · ')
          }
        ],
        totalAmount: bid.price,
        deliveryAddress: deliveryAddress.trim(),
        contactNumber: contactNumber.trim(),
        note: note ? note.trim() : '',
        ...payment,
        status: ORDER_STATUS.PLACED,
        statusHistory: [
          {
            status: ORDER_STATUS.PLACED,
            timestamp: new Date(),
            note: 'Order made from the chosen bid'
          }
        ]
      });
      onUndo(() => Order.deleteOne({ _id: created._id }));

      const linked = await CustomRequest.findByIdAndUpdate(
        request._id,
        { $set: { convertedOrder: created._id } },
        { new: true }
      );
      return { order: created, closedRequest: linked };
    });

    // Notify winning seller
    await createNotification({
      recipient: bid.seller,
      type: 'bid_accepted',
      title: `Your bid was accepted (#${order.orderNumber})`,
      message: `Your bid of Rs. ${bid.price.toLocaleString()} for "${request.title}" was accepted and converted into Order #${order.orderNumber}.`,
      link: '/seller/orders'
    });
    await releaseOpenBids(request, 'Another baker was selected for this custom order request.');

    return res.status(201).json({
      success: true,
      message: 'Bid accepted. Your order is placed.',
      order,
      request: closedRequest
    });
  } catch (error) {
    return sendRequestError(res, error, 'Server error. Bid was not accepted.');
  }
};
