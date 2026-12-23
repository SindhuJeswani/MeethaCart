import { User } from '../models/User.js';
import { Category } from '../models/Category.js';
import { Item } from '../models/Item.js';
import { Order } from '../models/Order.js';
import { CustomRequest } from '../models/CustomRequest.js';
import { Bid } from '../models/Bid.js';
import { SystemSettings } from '../models/SystemSettings.js';
import { createNotification, notifyFollowersOfItem } from '../services/notificationService.js';
import { endLiveSessions } from '../services/realtimeService.js';
import { releaseOpenBids } from '../services/customRequestService.js';
import { getSettings } from '../services/settingsService.js';
import { ORDER_STATUS } from '../config/orderConstants.js';
import { isBlocked, BLOCKED_MESSAGE } from '../utils/accountStatus.js';

/** Blocks a buyer or seller and signs them out everywhere at once (SRS 4.6). */
const applyBlock = async (user, reason) => {
  if (user.role === 'seller' && user.sellerStatus !== 'blocked') {
    user.statusBeforeBlock = user.sellerStatus;
    user.sellerStatus = 'blocked';
  }
  user.isBlocked = true;
  user.blockReason = reason;
  await user.save();
  endLiveSessions(user._id, BLOCKED_MESSAGE);
};

/**
 * @desc    Get platform KPI metrics for Admin Dashboard
 * @route   GET /api/admin/metrics
 * @access  Protected (Admin)
 */
export const getMetrics = async (req, res) => {
  try {
    const [
      totalUsers,
      totalBuyers,
      totalSellers,
      pendingSellers,
      approvedSellers,
      blockedSellers,
      totalCategories,
      totalItems,
      pendingItems,
      totalOrders,
      ordersByStatusArr
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ role: 'buyer' }),
      User.countDocuments({ role: 'seller' }),
      User.countDocuments({ role: 'seller', sellerStatus: 'pending' }),
      User.countDocuments({ role: 'seller', sellerStatus: 'approved' }),
      User.countDocuments({ role: 'seller', sellerStatus: 'blocked' }),
      Category.countDocuments(),
      Item.countDocuments(),
      Item.countDocuments({ approvalStatus: 'Pending' }),
      Order.countDocuments(),
      Order.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } }
      ])
    ]);

    const ordersByStatus = {
      Placed: 0,
      Accepted: 0,
      Preparing: 0,
      Ready: 0,
      Completed: 0,
      Rejected: 0
    };
    (ordersByStatusArr || []).forEach((g) => {
      if (g._id) ordersByStatus[g._id] = g.count;
    });

    return res.status(200).json({
      success: true,
      metrics: {
        totalUsers,
        totalBuyers,
        totalSellers,
        pendingSellers,
        approvedSellers,
        blockedSellers,
        totalCategories,
        totalItems,
        pendingItems,
        totalOrders,
        ordersByStatus
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * @desc    Get sellers with optional status & keyword filters
 * @route   GET /api/admin/sellers
 * @access  Protected (Admin)
 */
export const getSellers = async (req, res) => {
  try {
    const { status, search } = req.query;

    const query = { role: 'seller' };

    if (status && ['pending', 'approved', 'blocked'].includes(status)) {
      query.sellerStatus = status;
    }

    if (search && search.trim()) {
      const term = search.trim();
      query.$or = [
        { name: { $regex: term, $options: 'i' } },
        { email: { $regex: term, $options: 'i' } },
        { bakeryName: { $regex: term, $options: 'i' } }
      ];
    }

    const sellers = await User.find(query)
      .select('-password')
      .sort({ createdAt: -1 });

    // Append item count, orders, and sales for each seller
    const enrichedSellers = await Promise.all(
      sellers.map(async (s) => {
        const [itemCount, orders] = await Promise.all([
          Item.countDocuments({ seller: s._id }),
          Order.find({ seller: s._id })
        ]);
        const totalSales = orders
          .filter((o) => o.status === ORDER_STATUS.COMPLETED)
          .reduce((sum, o) => sum + (o.totalAmount || 0), 0);
        return {
          ...s.toObject(),
          itemCount,
          totalOrders: orders.length,
          totalSales
        };
      })
    );

    return res.status(200).json({
      success: true,
      count: enrichedSellers.length,
      sellers: enrichedSellers
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * @desc    Approve, block, or reset a seller's approval status
 * @route   PATCH /api/admin/sellers/:id/status
 * @access  Protected (Admin)
 */
/**
 * @desc    Get complete seller profile with full details, cake inventory, and transaction metrics
 * @route   GET /api/admin/sellers/:id
 * @access  Protected (Admin)
 */
export const getSellerDetails = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid seller ID format.'
      });
    }

    const seller = await User.findById(id).select('-password');
    if (!seller || seller.role !== 'seller') {
      return res.status(404).json({
        success: false,
        message: 'Seller account not found.'
      });
    }

    // 1. Complete Unrestricted Cake Listings for this seller (Admin sees all: active, inactive, out of stock)
    const items = await Item.find({ seller: id })
      .populate('category', 'name slug')
      .sort({ createdAt: -1 });

    // 2. Transaction & Metric Data (Orders)
    const orders = await Order.find({ seller: id })
      .populate('buyer', 'name email phone')
      .populate('items.item', 'title images price')
      .sort({ createdAt: -1 });

    // Compute sales and orders metrics
    const totalSales = orders
      .filter((o) => o.status === ORDER_STATUS.COMPLETED)
      .reduce((sum, o) => sum + (o.totalAmount || 0), 0);

    const pendingOrdersCount = orders.filter((o) => o.status === ORDER_STATUS.PLACED).length;
    const completedOrdersCount = orders.filter((o) => o.status === ORDER_STATUS.COMPLETED).length;
    const rejectedOrdersCount = orders.filter((o) => o.status === ORDER_STATUS.REJECTED).length;

    // Inventory status metrics
    const activeItems = items.filter((item) => item.isAvailable);
    const inactiveItems = items.filter((item) => !item.isAvailable);
    const inStockItems = items.filter((item) => item.stock > 0);
    const outOfStockItems = items.filter((item) => item.stock === 0);

    return res.status(200).json({
      success: true,
      seller,
      items,
      metrics: {
        totalSales,
        totalOrders: orders.length,
        completedOrders: completedOrdersCount,
        pendingOrders: pendingOrdersCount,
        rejectedOrders: rejectedOrdersCount,
        inventory: {
          total: items.length,
          active: activeItems.length,
          inactive: inactiveItems.length,
          inStock: inStockItems.length,
          outOfStock: outOfStockItems.length
        }
      },
      orders
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const updateSellerStatus = async (req, res) => {
  let targetStatus = req.body?.status;
  try {
    const { id } = req.params;
    const { status, reason } = req.body;
    targetStatus = status;

    const validStatuses = ['pending', 'approved', 'rejected', 'blocked'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status. Must be one of: [${validStatuses.join(', ')}]`
      });
    }

    const seller = await User.findById(id);
    if (!seller || seller.role !== 'seller') {
      return res.status(404).json({
        success: false,
        message: 'Seller account not found.'
      });
    }

    if (seller.role === 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Admin accounts cannot be blocked, suspended, or modified.'
      });
    }

    // Suspending from the seller page is the same as blocking the account, reason included
    if (status === 'blocked') {
      if (!reason || !reason.trim()) {
        return res.status(400).json({ success: false, message: 'Please enter a reason for blocking' });
      }
      await applyBlock(seller, reason.trim());
      return res.status(200).json({
        success: true,
        message: `Seller '${seller.bakeryName || seller.name}' has been blocked.`,
        seller
      });
    }

    if (isBlocked(seller) && status === 'pending') {
      return res.status(400).json({
        success: false,
        message: 'This account is blocked. Please unblock it first'
      });
    }

    // Already processed check for approval / rejection
    if ((status === 'approved' || status === 'rejected') && seller.sellerStatus !== 'pending') {
      return res.status(400).json({
        success: false,
        message: 'This request has already been processed'
      });
    }

    if (status === 'rejected') {
      if (!reason || !reason.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Please enter a reason for rejection'
        });
      }
      seller.rejectionReason = reason.trim();
    }

    if (status === 'approved') {
      seller.approvedAt = new Date();
      seller.approvedBy = req.user._id;
      seller.rejectionReason = null;
    }

    seller.sellerStatus = status;
    await seller.save();

    if (status === 'approved' || status === 'rejected') {
      await createNotification({
        recipient: seller._id,
        type: 'account_status',
        title: status === 'approved' ? 'Bakery Account Approved' : 'Bakery Account Rejected',
        message:
          status === 'approved'
            ? 'Congratulations! Your baker account has been approved. You can now add bakery items and accept orders.'
            : `Your baker application was rejected: "${seller.rejectionReason || 'Not specified'}".`,
        link: '/seller/dashboard'
      });
    }

    return res.status(200).json({
      success: true,
      message: `Seller '${seller.bakeryName || seller.name}' status changed to '${status}'.`,
      seller: {
        id: seller._id,
        name: seller.name,
        bakeryName: seller.bakeryName,
        email: seller.email,
        sellerStatus: seller.sellerStatus,
        approvedAt: seller.approvedAt,
        rejectionReason: seller.rejectionReason
      }
    });
  } catch (error) {
    if (targetStatus === 'approved') {
      return res.status(500).json({ success: false, message: 'Server error. Account was not approved.' });
    }
    if (targetStatus === 'rejected') {
      return res.status(500).json({ success: false, message: 'Server error. Request was not rejected.' });
    }
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * @desc    Block a user (buyer or seller) with reason
 * @route   PATCH /api/admin/users/:id/block
 * @access  Protected (Admin)
 */
export const blockUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    if (!reason || !reason.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a reason for blocking'
      });
    }

    const targetUser = await User.findById(id);
    if (!targetUser) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }
    if (targetUser.role === 'admin') {
      return res.status(403).json({ success: false, message: 'Admin accounts cannot be blocked.' });
    }

    await applyBlock(targetUser, reason.trim());

    return res.status(200).json({
      success: true,
      message: `User '${targetUser.name}' has been blocked.`,
      user: targetUser
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error. Account was not blocked.'
    });
  }
};

/**
 * @desc    Unblock a previously blocked user
 * @route   PATCH /api/admin/users/:id/unblock
 * @access  Protected (Admin)
 */
export const unblockUser = async (req, res) => {
  try {
    const { id } = req.params;
    const targetUser = await User.findById(id);
    if (!targetUser) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    targetUser.isBlocked = false;
    targetUser.blockReason = null;
    if (targetUser.role === 'seller' && targetUser.sellerStatus === 'blocked') {
      // Back to where the seller was: unblocking is not the same as approving
      targetUser.sellerStatus = targetUser.statusBeforeBlock || 'approved';
      targetUser.statusBeforeBlock = null;
    }
    await targetUser.save();

    await createNotification({
      recipient: targetUser._id,
      type: 'account_status',
      title: 'Account Unblocked',
      message: 'Your account has been unblocked. You can use MeethaCart again.',
      link: targetUser.role === 'seller' ? '/seller/dashboard' : '/buyer/dashboard'
    });

    return res.status(200).json({
      success: true,
      message: `User '${targetUser.name}' has been unblocked.`,
      user: targetUser
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error. Account was not unblocked.'
    });
  }
};

/**
 * @desc    Get user directory (buyers, sellers, admins)
 * @route   GET /api/admin/users
 * @access  Protected (Admin)
 */
export const getUsers = async (req, res) => {
  try {
    const { role, search, status, isBlocked, page = 1, limit = 50 } = req.query;

    const query = {};
    if (role && ['buyer', 'seller', 'admin'].includes(role)) {
      query.role = role;
    }

    if (isBlocked === 'true' || status === 'blocked') {
      query.$or = [{ isBlocked: true }, { sellerStatus: 'blocked' }];
    } else if (isBlocked === 'false' || status === 'active') {
      query.isBlocked = { $ne: true };
      query.sellerStatus = { $ne: 'blocked' };
    }

    if (search && search.trim()) {
      const term = search.trim();
      const searchConditions = [
        { name: { $regex: term, $options: 'i' } },
        { email: { $regex: term, $options: 'i' } }
      ];
      if (query.$or) {
        query.$and = [{ $or: query.$or }, { $or: searchConditions }];
        delete query.$or;
      } else {
        query.$or = searchConditions;
      }
    }

    const skip = (Number(page) - 1) * Number(limit);

    const [users, total] = await Promise.all([
      User.find(query)
        .select('-password')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Number(limit)),
      User.countDocuments(query)
    ]);

    return res.status(200).json({
      success: true,
      total,
      page: Number(page),
      pages: Math.ceil(total / Number(limit)),
      users
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * @desc    Orders marketplace monitoring (all orders + filters + summary counts)
 * @route   GET /api/admin/orders
 * @access  Protected (Admin)
 */
export const getAdminOrders = async (req, res) => {
  try {
    const { status, seller, buyer, date, startDate, endDate } = req.query;
    const query = {};

    if (status && status !== 'all') {
      query.status = status;
    }

    if (seller && seller.match(/^[0-9a-fA-F]{24}$/)) {
      query.seller = seller;
    }

    if (buyer && buyer.match(/^[0-9a-fA-F]{24}$/)) {
      query.buyer = buyer;
    }

    if (date) {
      const d = new Date(date);
      if (!isNaN(d.getTime())) {
        const start = new Date(d);
        start.setHours(0, 0, 0, 0);
        const end = new Date(d);
        end.setHours(23, 59, 59, 999);
        query.createdAt = { $gte: start, $lte: end };
      }
    } else if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) query.createdAt.$gte = new Date(startDate);
      if (endDate) query.createdAt.$lte = new Date(endDate);
    }

    const [orders, totalUsers, totalSellers, totalItems, totalOrders] = await Promise.all([
      Order.find(query)
        .populate('buyer', 'name email phone')
        .populate('seller', 'name bakeryName phone address')
        .sort({ createdAt: -1 }),
      User.countDocuments(),
      User.countDocuments({ role: 'seller' }),
      Item.countDocuments(),
      Order.countDocuments()
    ]);

    return res.status(200).json({
      success: true,
      count: orders.length,
      summary: {
        totalUsers,
        totalSellers,
        totalItems,
        totalOrders
      },
      orders
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * @desc    Delete user account (Admin protected)
 * @route   DELETE /api/admin/users/:id
 * @access  Protected (Admin)
 */
export const deleteUser = async (req, res) => {
  try {
    const { id } = req.params;
    const target = await User.findById(id);
    if (!target) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }
    if (target.role === 'admin') {
      return res.status(403).json({ success: false, message: 'Admin accounts cannot be deleted.' });
    }
    await User.findByIdAndDelete(id);
    return res.status(200).json({ success: true, message: 'User deleted successfully.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * @desc    Update user role (Admin protected)
 * @route   PATCH /api/admin/users/:id/role
 * @access  Protected (Admin)
 */
export const updateUserRole = async (req, res) => {
  try {
    const { id } = req.params;
    const { role } = req.body;
    const target = await User.findById(id);
    if (!target) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }
    if (target.role === 'admin') {
      return res.status(403).json({ success: false, message: 'Admin accounts cannot have their role changed.' });
    }
    if (role === 'admin') {
      return res.status(403).json({ success: false, message: 'Assigning admin role is prohibited.' });
    }
    if (!['buyer', 'seller'].includes(role)) {
      return res.status(400).json({ success: false, message: 'Invalid role. Only buyer and seller are allowed.' });
    }
    target.role = role;
    await target.save();
    return res.status(200).json({ success: true, message: `User role updated to ${role}.` });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * @desc    Get bakery items for admin review
 * @route   GET /api/admin/items
 * @access  Protected (Admin)
 */
export const getItemReviews = async (req, res) => {
  try {
    const { status = 'Pending', search } = req.query;
    const query = {};

    if (['Pending', 'Approved', 'Rejected'].includes(status)) {
      query.approvalStatus = status;
    } else if (status !== 'all') {
      query.approvalStatus = 'Pending';
    }

    if (search && search.trim()) {
      const term = search.trim();
      query.$or = [
        { title: { $regex: term, $options: 'i' } },
        { description: { $regex: term, $options: 'i' } }
      ];
    }

    const [items, pendingCount] = await Promise.all([
      Item.find(query)
        .populate('seller', 'name bakeryName email phone avatar sellerStatus')
        .populate('category', 'name slug')
        .populate('reviewedBy', 'name email')
        .sort({ createdAt: -1 }),
      Item.countDocuments({ approvalStatus: 'Pending' })
    ]);

    return res.status(200).json({ success: true, count: items.length, pendingCount, items });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * @desc    Approve a bakery item
 * @route   PATCH /api/admin/items/:id/accept
 * @access  Protected (Admin)
 */
export const acceptItem = async (req, res) => {
  try {
    const { id } = req.params;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return res.status(400).json({ success: false, message: 'Invalid item ID format.' });
    }

    const item = await Item.findById(id);
    if (!item) {
      return res.status(404).json({ success: false, message: 'Bakery item not found.' });
    }
    if (item.approvalStatus !== 'Pending') {
      return res.status(400).json({ success: false, message: 'This item has already been reviewed' });
    }

    const isUpdate = Boolean(item.wasPublished);
    item.wasPublished = true;
    item.approvalStatus = 'Approved';
    item.rejectionReason = null;
    item.reviewedBy = req.user._id;
    item.reviewedAt = new Date();
    await item.save();

    await item.populate('seller', 'name bakeryName');
    const sellerName = item.seller?.bakeryName || item.seller?.name || 'A baker you follow';
    await notifyFollowersOfItem({
      sellerId: item.seller?._id || item.seller,
      sellerName,
      itemTitle: item.title,
      itemId: item._id,
      isUpdate
    });
    await createNotification({
      recipient: item.seller?._id || item.seller,
      type: 'account_status',
      title: `Item Approved: ${item.title}`,
      message: `Your item "${item.title}" is now live on the marketplace.`,
      link: `/items/${item._id}`
    });

    return res.status(200).json({
      success: true,
      message: `Item '${item.title}' has been approved and is now live on the marketplace.`,
      item
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * @desc    Reject a bakery item with a reason
 * @route   PATCH /api/admin/items/:id/reject
 * @access  Protected (Admin)
 */
export const rejectItem = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return res.status(400).json({ success: false, message: 'Invalid item ID format.' });
    }

    const item = await Item.findById(id);
    if (!item) {
      return res.status(404).json({ success: false, message: 'Bakery item not found.' });
    }
    if (item.approvalStatus !== 'Pending') {
      return res.status(400).json({ success: false, message: 'This item has already been reviewed' });
    }
    if (!reason || !reason.trim()) {
      return res.status(400).json({ success: false, message: 'Please enter a reason for rejection' });
    }

    item.approvalStatus = 'Rejected';
    item.rejectionReason = reason.trim();
    item.reviewedBy = req.user._id;
    item.reviewedAt = new Date();
    await item.save();

    return res.status(200).json({
      success: true,
      message: `Item '${item.title}' has been rejected.`,
      item
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * @desc    Get custom requests & bids for admin moderation (SRS 4.35)
 * @route   GET /api/admin/moderation
 * @access  Protected (Admin)
 */
export const getModerationContent = async (req, res) => {
  try {
    const { search = '' } = req.query;
    const reqQuery = { status: { $ne: 'Removed' } };
    const bidQuery = { status: { $ne: 'Removed' } };

    if (search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      reqQuery.$or = [{ title: regex }, { description: regex }, { occasion: regex }];
      bidQuery.note = regex;
    }

    const [requests, bids] = await Promise.all([
      CustomRequest.find(reqQuery)
        .populate('buyer', 'name email')
        .sort({ createdAt: -1 })
        .limit(50),
      Bid.find(bidQuery)
        .populate('seller', 'name bakeryName email')
        .populate('request', 'title status')
        .sort({ createdAt: -1 })
        .limit(50)
    ]);

    return res.status(200).json({
      success: true,
      requests,
      bids
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * @desc    Remove an inappropriate custom request with mandatory reason (SRS 4.35)
 * @route   PATCH /api/admin/moderation/requests/:id/remove
 * @access  Protected (Admin)
 */
export const removeCustomRequest = async (req, res) => {
  try {
    const { reason } = req.body;
    if (!reason || !reason.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a reason for removal'
      });
    }

    const request = await CustomRequest.findById(req.params.id);
    if (!request) {
      return res.status(404).json({ success: false, message: 'Custom request not found.' });
    }

    request.status = 'Removed';
    request.removalReason = reason.trim();
    await request.save();
    await releaseOpenBids(request, 'An admin removed this request.');

    await createNotification({
      recipient: request.buyer,
      type: 'moderation',
      title: `Custom Request Removed: "${request.title}"`,
      message: `An admin removed your custom request. Reason: "${request.removalReason}".`,
      link: '/custom-requests'
    });

    return res.status(200).json({
      success: true,
      message: 'Custom request removed.',
      request
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error. Content was not removed.' });
  }
};

/**
 * @desc    Remove an inappropriate bid with mandatory reason (SRS 4.35)
 * @route   PATCH /api/admin/moderation/bids/:id/remove
 * @access  Protected (Admin)
 */
export const removeBid = async (req, res) => {
  try {
    const { reason } = req.body;
    if (!reason || !reason.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a reason for removal'
      });
    }

    const bid = await Bid.findById(req.params.id);
    if (!bid) {
      return res.status(404).json({ success: false, message: 'Bid not found.' });
    }

    bid.status = 'Removed';
    bid.removalReason = reason.trim();
    await bid.save();

    await createNotification({
      recipient: bid.seller,
      type: 'moderation',
      title: 'Bid Removed by Admin',
      message: `An admin removed your bid. Reason: "${bid.removalReason}".`,
      link: '/seller/custom-requests'
    });

    return res.status(200).json({
      success: true,
      message: 'Bid removed.',
      bid
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error. Content was not removed.' });
  }
};

/**
 * @desc    Get global system settings (SRS 4.34)
 * @route   GET /api/admin/settings
 * @access  Protected (Admin)
 */
export const getSystemSettings = async (req, res) => {
  try {
    return res.status(200).json({ success: true, settings: await getSettings() });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * @desc    Update global system settings (SRS 4.34)
 * @route   PUT /api/admin/settings
 * @access  Protected (Admin)
 */
export const updateSystemSettings = async (req, res) => {
  try {
    const { defaultBiddingDays, demoWalletMaxTopup, allowGuestBrowsing } = req.body;

    const days = Number(defaultBiddingDays);
    const maxTopup = Number(demoWalletMaxTopup);

    if (!Number.isFinite(days) || days < 1 || days > 60) {
      return res.status(400).json({
        success: false,
        message: 'Invalid setting value: default bidding period must be 1–60 days.'
      });
    }

    if (!Number.isFinite(maxTopup) || maxTopup < 100 || maxTopup > 1000000) {
      return res.status(400).json({
        success: false,
        message: 'Invalid setting value: the wallet limit must be between Rs. 100 and Rs. 1,000,000.'
      });
    }

    const settings = await SystemSettings.findOneAndUpdate(
      { key: 'global' },
      {
        $set: {
          defaultBiddingDays: Math.round(days),
          demoWalletMaxTopup: Math.round(maxTopup),
          ...(typeof allowGuestBrowsing === 'boolean' && { allowGuestBrowsing })
        }
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    return res.status(200).json({
      success: true,
      message: 'System settings saved.',
      settings
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error. Changes were not saved.' });
  }
};
