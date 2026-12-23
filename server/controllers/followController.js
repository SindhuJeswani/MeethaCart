import mongoose from 'mongoose';
import { Follow } from '../models/Follow.js';
import { User } from '../models/User.js';

/**
 * @desc    Follow an approved seller
 * @route   POST /api/follows/:sellerId
 * @access  Protected (Buyer)
 */
export const followSeller = async (req, res) => {
  try {
    const { sellerId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(sellerId)) {
      return res.status(400).json({ success: false, message: 'Invalid seller ID.' });
    }

    const seller = await User.findById(sellerId);
    if (!seller || seller.role !== 'seller' || seller.sellerStatus !== 'approved' || seller.isBlocked) {
      return res.status(404).json({ success: false, message: 'Baker not found or unavailable.' });
    }

    const existing = await Follow.findOne({ buyer: req.user._id, seller: sellerId });
    if (existing) {
      return res.status(400).json({
        success: false,
        message: 'You are already following this baker.'
      });
    }

    await Follow.create({ buyer: req.user._id, seller: sellerId });
    const followerCount = await Follow.countDocuments({ seller: sellerId });

    return res.status(201).json({
      success: true,
      message: `You are now following ${seller.bakeryName || seller.name}.`,
      isFollowing: true,
      followerCount
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: 'You are already following this baker.'
      });
    }
    return res.status(500).json({
      success: false,
      message: 'Server error. Please try again.'
    });
  }
};

/**
 * @desc    Unfollow a seller
 * @route   DELETE /api/follows/:sellerId
 * @access  Protected (Buyer)
 */
export const unfollowSeller = async (req, res) => {
  try {
    const { sellerId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(sellerId)) {
      return res.status(400).json({ success: false, message: 'Invalid seller ID.' });
    }

    await Follow.findOneAndDelete({ buyer: req.user._id, seller: sellerId });
    const followerCount = await Follow.countDocuments({ seller: sellerId });

    return res.status(200).json({
      success: true,
      message: 'Unfollowed baker.',
      isFollowing: false,
      followerCount
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error. Please try again.'
    });
  }
};

/**
 * @desc    Get buyer's followed sellers list
 * @route   GET /api/follows/my-following
 * @access  Protected (Buyer)
 */
export const getMyFollowing = async (req, res) => {
  try {
    const follows = await Follow.find({ buyer: req.user._id })
      .populate('seller', 'name bakeryName address bio avatar sellerStatus isBlocked')
      .sort({ createdAt: -1 });

    const sellers = follows
      .map((f) => f.seller)
      .filter((s) => s && !s.isBlocked && s.sellerStatus === 'approved');

    return res.status(200).json({
      success: true,
      count: sellers.length,
      sellers
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error. Please try again.'
    });
  }
};

/**
 * @desc    Get follow status for a buyer on a seller
 * @route   GET /api/follows/status/:sellerId
 * @access  Protected (Buyer)
 */
export const getFollowStatus = async (req, res) => {
  try {
    const { sellerId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(sellerId)) {
      return res.status(400).json({ success: false, message: 'Invalid seller ID.' });
    }

    const [follow, followerCount] = await Promise.all([
      Follow.findOne({ buyer: req.user._id, seller: sellerId }),
      Follow.countDocuments({ seller: sellerId })
    ]);

    return res.status(200).json({
      success: true,
      isFollowing: Boolean(follow),
      followerCount
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error. Please try again.'
    });
  }
};

/**
 * @desc    Public follower count for a seller
 * @route   GET /api/follows/count/:sellerId
 * @access  Public
 */
export const getSellerFollowerCount = async (req, res) => {
  try {
    const { sellerId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(sellerId)) {
      return res.status(400).json({ success: false, message: 'Invalid seller ID.' });
    }
    const followerCount = await Follow.countDocuments({ seller: sellerId });
    return res.status(200).json({ success: true, followerCount });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error. Please try again.' });
  }
};
