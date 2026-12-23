import mongoose from 'mongoose';
import { Conversation } from '../models/Conversation.js';
import { Message, MAX_MESSAGE_LENGTH } from '../models/Message.js';
import { CustomRequest } from '../models/CustomRequest.js';
import { Bid } from '../models/Bid.js';
import { closeExpiredRequests } from './customRequestService.js';
import { pushToUser } from './realtimeService.js';
import { UserFacingError } from '../utils/allOrNothing.js';
import { isBlocked } from '../utils/accountStatus.js';

const PAGE = 50;
const CLOSED = 'This request is closed, so you can no longer write here';
const PEOPLE = 'name bakeryName isBlocked sellerStatus';

const otherSide = { buyer: 'seller', seller: 'buyer' };
const nameOf = (user) => user?.bakeryName || user?.name || 'Deleted account';
const idOf = (value) => String(value?._id || value);

/** People can write while the request is open. After that only the buyer and the final baker can. */
const canWrite = async (request, sellerId) => {
  if (request?.status === 'Open') return true;
  if (request?.status !== 'Closed' || !request.acceptedBid) return false;
  return Boolean(await Bid.exists({ _id: request.acceptedBid, seller: sellerId }));
};

/** The chat as one side sees it: who the other person is and what is unread. */
const viewFor = (chat, role) => {
  const other = chat[otherSide[role]];
  return {
    _id: chat._id,
    request: chat.request && { _id: chat.request._id, title: chat.request.title, status: chat.request.status },
    other: { _id: other?._id, name: nameOf(other) },
    lastMessage: chat.lastMessage,
    lastMessageAt: chat.lastMessageAt,
    unread: chat.unread[role]
  };
};

/** Finds a chat this user takes part in. To everyone else it does not exist. */
const findMyChat = async (user, chatId) => {
  const chat =
    mongoose.isValidObjectId(chatId) &&
    (await Conversation.findOne({ _id: chatId, [user.role]: user._id })
      .populate('buyer seller', PEOPLE)
      .populate('request', 'title status acceptedBid'));
  if (!chat) throw new UserFacingError('Chat not found', 404);
  return chat;
};

/** Opens the chat about a request, or returns the one that is already there. */
export const openChat = async (user, { requestId, sellerId }) => {
  await closeExpiredRequests();
  const request = mongoose.isValidObjectId(requestId) && (await CustomRequest.findById(requestId));
  const isBuyer = user.role === 'buyer';
  if (!request || request.status === 'Removed' || (isBuyer && idOf(request.buyer) !== idOf(user))) {
    throw new UserFacingError('Custom request not found.', 404);
  }

  const seller = isBuyer ? sellerId : user._id;
  const key = { request: request._id, seller };
  const existing = mongoose.isValidObjectId(seller) && (await Conversation.findOne(key));
  if (existing) return existing;

  if (isBuyer && !(mongoose.isValidObjectId(seller) && (await Bid.exists({ ...key, status: { $ne: 'Removed' } })))) {
    throw new UserFacingError('This baker has not answered your request');
  }
  if (!(await canWrite(request, seller))) throw new UserFacingError(CLOSED);

  try {
    return await Conversation.create({ ...key, buyer: request.buyer });
  } catch (error) {
    // Both sides, or a double click, opened it at the same moment.
    if (error.code === 11000) return Conversation.findOne(key);
    throw error;
  }
};

/** All chats of a user that have messages, newest first. */
export const listChats = async (user) => {
  const chats = await Conversation.find({ [user.role]: user._id, lastMessageAt: { $ne: null } })
    .populate('buyer seller', PEOPLE)
    .populate('request', 'title status')
    .sort({ lastMessageAt: -1 });
  return chats.map((chat) => viewFor(chat, user.role));
};

export const countUnread = async (user) => {
  const [sum] = await Conversation.aggregate([
    { $match: { [user.role]: user._id } },
    { $group: { _id: null, unread: { $sum: `$unread.${user.role}` } } }
  ]);
  return sum?.unread || 0;
};

/** One page of messages, oldest first. `before` is the first message already on screen. */
export const readChat = async (user, chatId, before) => {
  const chat = await findMyChat(user, chatId);
  const older = mongoose.isValidObjectId(before) ? { _id: { $lt: before } } : {};
  const found = await Message.find({ conversation: chat._id, ...older })
    .sort({ _id: -1 })
    .limit(PAGE + 1)
    .lean();
  return {
    chat: viewFor(chat, user.role),
    messages: found.slice(0, PAGE).reverse(),
    hasMore: found.length > PAGE,
    canWrite: await canWrite(chat.request, chat.seller?._id)
  };
};

export const markRead = async (user, chatId) => {
  const chat = await findMyChat(user, chatId);
  await Conversation.updateOne({ _id: chat._id }, { $set: { [`unread.${user.role}`]: 0 } });
};

/** Saves a message and shows it at once in every open tab of both people. */
export const sendMessage = async (user, chatId, value) => {
  await closeExpiredRequests();
  const chat = await findMyChat(user, chatId);
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) throw new UserFacingError('Please write a message');
  if (text.length > MAX_MESSAGE_LENGTH) {
    throw new UserFacingError(`A message can have up to ${MAX_MESSAGE_LENGTH.toLocaleString()} letters`);
  }
  if (!(await canWrite(chat.request, chat.seller?._id))) throw new UserFacingError(CLOSED);

  const receiver = chat[otherSide[user.role]];
  if (!receiver || isBlocked(receiver)) throw new UserFacingError('This account is no longer available');

  const message = await Message.create({ conversation: chat._id, sender: user._id, text });
  await Conversation.updateOne(
    { _id: chat._id },
    {
      $set: { lastMessage: text.slice(0, 120), lastMessageAt: message.createdAt },
      $inc: { [`unread.${otherSide[user.role]}`]: 1 }
    }
  );

  const event = { chatId: chat._id, message, from: nameOf(user), requestTitle: chat.request.title };
  pushToUser(receiver._id, 'chat:message', event);
  pushToUser(user._id, 'chat:message', event);
  return message;
};

/** The chats with messages of several requests, grouped by request. */
export const chatsByRequest = async (user, requestIds) => {
  const chats = await Conversation.find({
    request: { $in: requestIds },
    [user.role]: user._id,
    lastMessageAt: { $ne: null }
  })
    .populate('seller', 'name bakeryName')
    .sort({ lastMessageAt: -1 })
    .lean();
  const grouped = new Map();
  for (const { _id, request, seller, lastMessage, unread } of chats) {
    const key = String(request);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push({ _id, seller, lastMessage, unread: unread[user.role] });
  }
  return grouped;
};
