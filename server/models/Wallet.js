import mongoose from 'mongoose';

const walletTransactionSchema = new mongoose.Schema(
  {
    transactionId: {
      type: String,
      required: true,
      trim: true
    },
    type: {
      type: String,
      required: true,
      enum: ['credit', 'debit', 'refund']
    },
    amount: {
      type: Number,
      required: true,
      min: [1, 'Transaction amount must be positive']
    },
    // Rupees or points. Refunds come back as points, 1 point = Rs. 1.
    unit: {
      type: String,
      enum: ['money', 'points'],
      default: 'money'
    },
    description: {
      type: String,
      required: true,
      trim: true
    },
    method: {
      type: String,
      default: 'Wallet',
      trim: true
    },
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      default: null
    },
    orderNumber: {
      type: String,
      default: null,
      trim: true
    },
    status: {
      type: String,
      enum: ['success', 'failed'],
      default: 'success'
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  },
  { _id: true }
);

const walletSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true
    },
    balance: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Wallet balance cannot be negative']
    },
    points: {
      type: Number,
      default: 0,
      min: [0, 'Points cannot be negative']
    },
    transactions: {
      type: [walletTransactionSchema],
      default: []
    }
  },
  {
    timestamps: true
  }
);

export const Wallet = mongoose.model('Wallet', walletSchema);
