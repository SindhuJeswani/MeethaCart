import express from 'express';
import { getMe, updateProfile, getPublicSellerProfile, getSellerNames } from '../controllers/userController.js';
import { protect, allowGuests } from '../middleware/authMiddleware.js';
import { uploadItemImages, handleUploadError } from '../middleware/uploadMiddleware.js';

const router = express.Router();

// Public seller storefront profile
router.get('/sellers', allowGuests, getSellerNames);
router.get('/seller/:id', allowGuests, getPublicSellerProfile);

// Authenticated user profile routes
router.get('/me', protect, getMe);
router.put('/profile', protect, uploadItemImages.single('logo'), handleUploadError, updateProfile);

export default router;
