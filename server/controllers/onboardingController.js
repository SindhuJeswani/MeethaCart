import fs from 'fs/promises';
import { User } from '../models/User.js';
import { notifyMany } from '../services/notificationService.js';
import { readBakeryCategories } from '../utils/bakeryCategories.js';
import { UserFacingError } from '../utils/allOrNothing.js';

const requireText = (value, message) => {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) throw new UserFacingError(message);
  return text;
};

/** Every admin hears about a new seller request once, when the store information arrives (SRS 4.2). */
const notifyAdmins = async (seller) => {
  const admins = await User.find({ role: 'admin' }).select('_id');
  await notifyMany(
    admins.map((admin) => admin._id),
    {
      type: 'account_status',
      title: 'New Seller Request',
      message: `${seller.bakeryName} (${seller.name}) is waiting for your approval.`,
      link: `/admin/sellers/${seller._id}`
    }
  );
};

const saveStoreInformation = async (seller, body, logo) => {
  if (seller.sellerStatus !== 'pending') {
    throw new UserFacingError('This request has already been processed');
  }
  seller.bakeryName = requireText(body.bakeryName, 'Store name is required');
  seller.bio = requireText(body.bio, 'Store description is required');
  seller.storeAddress = requireText(body.storeAddress, 'Store address is required');
  seller.bakeryCategories = await readBakeryCategories(body.bakeryCategories);
  if (seller.bakeryCategories.length === 0) {
    throw new UserFacingError('Please choose at least one bakery category');
  }
  if (logo) seller.avatar = `/uploads/${logo.filename}`;

  const isFirstTime = !seller.storeInfoSubmittedAt;
  if (isFirstTime) seller.storeInfoSubmittedAt = new Date();
  await seller.save();
  if (isFirstTime) await notifyAdmins(seller);
};

/**
 * @desc    Last step of sign-up: a buyer's delivery address or a seller's store information
 * @route   POST /api/auth/complete-profile
 * @access  Onboarding pass issued after email verification
 */
export const completeProfile = async (req, res) => {
  try {
    if (req.user.role === 'seller') {
      await saveStoreInformation(req.user, req.body, req.file);
      return res.status(200).json({
        success: true,
        message: 'Store information saved. Your seller account is awaiting admin approval.'
      });
    }

    req.user.address = requireText(req.body.address, 'Please enter a delivery address');
    await req.user.save();
    return res.status(200).json({ success: true, message: 'Profile completed. You can now sign in.' });
  } catch (error) {
    if (req.file) await fs.rm(req.file.path, { force: true });
    if (error instanceof UserFacingError) {
      return res.status(error.status).json({ success: false, message: error.message });
    }
    if (error.name === 'ValidationError') {
      return res.status(400).json({ success: false, message: Object.values(error.errors)[0].message });
    }
    console.error('[Complete Profile Error]:', error);
    return res.status(500).json({ success: false, message: 'Server error. Please try again later.' });
  }
};
