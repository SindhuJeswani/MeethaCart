import express from 'express';
import {
  register,
  verifyOtp,
  login,
  resendOtp,
  forgotPassword,
  resetPassword
} from '../controllers/authController.js';
import { completeProfile } from '../controllers/onboardingController.js';
import { protectOnboarding } from '../middleware/authMiddleware.js';
import { authLimiter, otpLimiter } from '../middleware/rateLimiter.js';
import { uploadItemImages, handleUploadError } from '../middleware/uploadMiddleware.js';

const router = express.Router();

// Registration flow
router.post('/register', authLimiter, register);
router.post('/verify-otp', otpLimiter, verifyOtp);
router.post(
  '/complete-profile',
  authLimiter,
  protectOnboarding,
  uploadItemImages.single('logo'),
  handleUploadError,
  completeProfile
);

// Sign in (email and password)
router.post('/login', authLimiter, login);

// OTP Resend
router.post('/resend-otp', otpLimiter, resendOtp);

// Password recovery
router.post('/forgot-password', authLimiter, forgotPassword);
router.post('/reset-password', otpLimiter, resetPassword);

export default router;
