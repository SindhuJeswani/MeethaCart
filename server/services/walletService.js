import mongoose from 'mongoose';
import { Wallet } from '../models/Wallet.js';

/**
 * Generate a unique readable demo transaction ID
 */
export const generateTransactionId = () => {
  const ts = Date.now().toString().slice(-6);
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `TXN-${ts}-${rand}`;
};

/**
 * Retrieve existing demo wallet for user or create one with 0 balance.
 */
export const getOrCreateWallet = async (userId) => {
  let wallet = await Wallet.findOne({ user: userId });
  if (!wallet) {
    try {
      wallet = await Wallet.create({
        user: userId,
        balance: 0,
        transactions: []
      });
    } catch (err) {
      // Handle race condition if another concurrent request created the wallet
      if (err.code === 11000) {
        wallet = await Wallet.findOne({ user: userId });
      } else {
        throw err;
      }
    }
  }
  return wallet;
};

/**
 * Credit funds (top-up, refund, or seller payout) to a user's demo wallet.
 */
export const creditWallet = async ({
  userId,
  amount,
  type = 'credit',
  description,
  method = 'Demo Wallet',
  orderId = null,
  orderNumber = null
}) => {
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    throw new Error('Invalid credit amount');
  }

  await getOrCreateWallet(userId);

  const tx = {
    transactionId: generateTransactionId(),
    type,
    amount: numericAmount,
    description,
    method,
    orderId,
    orderNumber,
    status: 'success',
    createdAt: new Date()
  };

  const updatedWallet = await Wallet.findOneAndUpdate(
    { user: userId },
    {
      $inc: { balance: numericAmount },
      $push: {
        transactions: {
          $each: [tx],
          $position: 0
        }
      }
    },
    { new: true }
  );

  return { wallet: updatedWallet, transaction: tx };
};

/**
 * Atomically debit funds from a user's demo wallet if balance is sufficient.
 * Returns null if balance is insufficient.
 */
export const debitWallet = async ({
  userId,
  amount,
  description,
  method = 'Wallet Payment',
  orderId = null,
  orderNumber = null
}) => {
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    throw new Error('Invalid debit amount');
  }

  await getOrCreateWallet(userId);

  const tx = {
    _id: new mongoose.Types.ObjectId(),
    transactionId: generateTransactionId(),
    type: 'debit',
    amount: numericAmount,
    description,
    method,
    orderId,
    orderNumber,
    status: 'success',
    createdAt: new Date()
  };

  const updatedWallet = await Wallet.findOneAndUpdate(
    {
      user: userId,
      balance: { $gte: numericAmount }
    },
    {
      $inc: { balance: -numericAmount },
      $push: {
        transactions: {
          $each: [tx],
          $position: 0
        }
      }
    },
    { new: true }
  );

  if (!updatedWallet) {
    return null;
  }

  return { wallet: updatedWallet, transaction: tx };
};

/**
 * Takes back a payment whose order could not be created: the money returns and the entry disappears,
 * so the wallet looks as if nothing happened (SRS 4.16 and 4.26).
 */
export const undoDebit = ({ userId, transaction }) =>
  Wallet.updateOne(
    { user: userId, 'transactions._id': transaction._id },
    {
      $inc: { balance: transaction.amount },
      $pull: { transactions: { _id: transaction._id } }
    }
  );
