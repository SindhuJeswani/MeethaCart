import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import {
  getChat,
  getMyChats,
  getUnreadCount,
  postMessage,
  readMessages,
  startChat
} from '../controllers/chatController.js';

const router = express.Router();

router.use(protect, authorize('buyer', 'seller'));

router.get('/', getMyChats);
router.post('/', startChat);
router.get('/unread', getUnreadCount);
router.get('/:id', getChat);
router.post('/:id/messages', postMessage);
router.patch('/:id/read', readMessages);

export default router;
