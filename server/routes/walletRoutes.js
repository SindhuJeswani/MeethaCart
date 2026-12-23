import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { getMyWallet, addDemoFunds } from '../controllers/walletController.js';

const router = express.Router();

router.get('/', protect, authorize('buyer', 'seller'), getMyWallet);
router.post('/topup', protect, authorize('buyer'), addDemoFunds);

export default router;
