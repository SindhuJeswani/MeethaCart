import { Notification } from '../models/Notification.js';
import { Follow } from '../models/Follow.js';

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
    return await Notification.create({
      recipient,
      type,
      title,
      message,
      link
    });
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
    return await Notification.insertMany(docs);
  } catch (err) {
    console.warn('[Notification] Failed to notify multiple users:', err.message);
    return [];
  }
};

/**
 * Notify all buyers following a seller when the seller adds a new item
 */
export const notifyFollowersOfNewItem = async ({ sellerId, sellerName, itemTitle, itemId }) => {
  try {
    const followers = await Follow.find({ seller: sellerId }).select('buyer');
    const buyerIds = followers.map((f) => f.buyer);
    if (buyerIds.length === 0) return [];
    return await notifyMany(buyerIds, {
      type: 'followed_seller_item',
      title: `New Bake from ${sellerName}`,
      message: `${sellerName} just listed "${itemTitle}". Check it out!`,
      link: `/items/${itemId}`
    });
  } catch (err) {
    console.warn('[Notification] Failed to notify followers:', err.message);
    return [];
  }
};
