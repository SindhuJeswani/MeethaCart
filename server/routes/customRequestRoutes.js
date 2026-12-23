import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { uploadItemImages, handleUploadError } from '../middleware/uploadMiddleware.js';
import {
  createCustomRequest,
  getMyCustomRequests,
  updateCustomRequest,
  closeCustomRequest,
  getOpenCustomRequests,
  submitBid,
  withdrawBid,
  acceptBid
} from '../controllers/customRequestController.js';

const router = express.Router();

router.use(protect);

// Buyer routes
router.post(
  '/',
  authorize('buyer'),
  uploadItemImages.array('images', 5),
  handleUploadError,
  createCustomRequest
);
router.get('/my-requests', authorize('buyer'), getMyCustomRequests);
router.patch('/:id', authorize('buyer'), updateCustomRequest);
router.patch('/:id/close', authorize('buyer'), closeCustomRequest);
router.post('/:id/bids/:bidId/accept', authorize('buyer'), acceptBid);

// Seller routes
router.get('/open', authorize('seller', 'admin'), getOpenCustomRequests);
router.post(
  '/:id/bids',
  authorize('seller'),
  uploadItemImages.array('images', 5),
  handleUploadError,
  submitBid
);
router.delete('/:id/bids/:bidId', authorize('seller'), withdrawBid);

export default router;
