import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import {
  followSeller,
  unfollowSeller,
  getMyFollowing,
  getFollowStatus,
  getSellerFollowerCount
} from '../controllers/followController.js';

const router = express.Router();

router.get('/count/:sellerId', getSellerFollowerCount);
router.get('/my-following', protect, authorize('buyer'), getMyFollowing);
router.get('/status/:sellerId', protect, authorize('buyer'), getFollowStatus);
router.post('/:sellerId', protect, authorize('buyer'), followSeller);
router.delete('/:sellerId', protect, authorize('buyer'), unfollowSeller);

export default router;
