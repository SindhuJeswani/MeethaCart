import mongoose from 'mongoose';

/** A chat between one buyer and one baker about one custom request. */
const conversationSchema = new mongoose.Schema(
  {
    request: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CustomRequest',
      required: true
    },
    buyer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    seller: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    lastMessage: {
      type: String,
      default: ''
    },
    // Empty until somebody writes. A chat without messages is not listed.
    lastMessageAt: {
      type: Date,
      default: null
    },
    // How many messages each side has not read yet.
    unread: {
      buyer: { type: Number, default: 0 },
      seller: { type: Number, default: 0 }
    }
  },
  {
    timestamps: true
  }
);

conversationSchema.index({ request: 1, seller: 1 }, { unique: true });

export const Conversation = mongoose.model('Conversation', conversationSchema);
