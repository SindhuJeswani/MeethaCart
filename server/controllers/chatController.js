import { countUnread, listChats, markRead, openChat, readChat, sendMessage } from '../services/chatService.js';
import { UserFacingError } from '../utils/allOrNothing.js';

/** Runs one chat action and sends its result, or the reason it was refused. */
const answer = (action, status = 200) => async (req, res) => {
  try {
    return res.status(status).json({ success: true, ...(await action(req)) });
  } catch (error) {
    if (error instanceof UserFacingError) {
      return res.status(error.status).json({ success: false, message: error.message });
    }
    console.error('[Chat Error]:', error);
    return res.status(500).json({ success: false, message: 'Server error. Please try again later.' });
  }
};

/**
 * @desc    Chats between a buyer and a baker about a custom request
 * @access  Protected (Buyer, Seller), only for the two people in the chat
 */
export const getMyChats = answer(async ({ user }) => ({ chats: await listChats(user) }));
export const getUnreadCount = answer(async ({ user }) => ({ unread: await countUnread(user) }));
export const startChat = answer(async ({ user, body }) => ({ chat: await openChat(user, body) }));
export const getChat = answer(({ user, params, query }) => readChat(user, params.id, query.before));
export const postMessage = answer(
  async ({ user, params, body }) => ({ message: await sendMessage(user, params.id, body.text) }),
  201
);
export const readMessages = answer(({ user, params }) => markRead(user, params.id));
