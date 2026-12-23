import { Notification } from '../models/Notification.js';
import { Follow } from '../models/Follow.js';
import { pushToUser } from './realtimeService.js';

const showLive = (notification) =>
  pushToUser(notification.recipient, 'notification:new', notification);

/**
 * Create a single in-app notification safely (never throws to break main workflow)
 */
export const createNotification = async ({
  recipient,
  type,
  title,
  message,
  link = '/'
}) => {
  try {
    if (!recipient || !type || !title || !message) return null;
    const notification = await Notification.create({
      recipient,
      type,
      title,
      message,
      link
    });
    showLive(notification);
    return notification;
  } catch (err) {
    console.warn('[Notification] Failed to create notification:', err.message);
    return null;
  }
};

/**
 * Create notifications for multiple recipients
 */
export const notifyMany = async (recipients, payload) => {
  try {
    const uniqueIds = [...new Set((recipients || []).map((id) => id?.toString()).filter(Boolean))];
    if (uniqueIds.length === 0) return [];
    const docs = uniqueIds.map((recipient) => ({
      recipient,
      type: payload.type,
      title: payload.title,
      message: payload.message,
      link: payload.link || '/'
    }));
    const notifications = await Notification.insertMany(docs);
    notifications.forEach(showLive);
    return notifications;
  } catch (err) {
    console.warn('[Notification] Failed to notify multiple users:', err.message);
    return [];
  }
};

/**
 * Notify all buyers following a seller when an item goes live, or goes live again after an update
 */
export const notifyFollowersOfItem = async ({ sellerId, sellerName, itemTitle, itemId, isUpdate = false }) => {
  try {
    const followers = await Follow.find({ seller: sellerId }).select('buyer');
    const buyerIds = followers.map((f) => f.buyer);
    if (buyerIds.length === 0) return [];
    return await notifyMany(buyerIds, {
      type: 'followed_seller_item',
      title: `${isUpdate ? 'Updated' : 'New'} Bake from ${sellerName}`,
      message: `${sellerName} just ${isUpdate ? 'updated' : 'listed'} "${itemTitle}". Check it out!`,
      link: `/items/${itemId}`
    });
  } catch (err) {
    console.warn('[Notification] Failed to notify followers:', err.message);
    return [];
  }
};
