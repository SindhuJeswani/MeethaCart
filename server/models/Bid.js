import mongoose from 'mongoose';

const bidSchema = new mongoose.Schema(
  {
    request: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CustomRequest',
      required: true,
      index: true
    },
    seller: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    price: {
      type: Number,
      required: [true, 'Bid price is required'],
      min: [1, 'Price must be a positive number']
    },
    // True when the baker took the request at the buyer's budget with the Accept button.
    acceptsBudget: {
      type: Boolean,
      default: false
    },
    deliveryTime: {
      type: String,
      required: [true, 'Delivery time is required'],
      trim: true
    },
    note: {
      type: String,
      required: [true, 'Bid note is required'],
      trim: true
    },
    images: {
      type: [String],
      default: []
    },
    status: {
      type: String,
      enum: ['Active', 'Accepted', 'Not Selected', 'Withdrawn', 'Removed'],
      default: 'Active',
      index: true
    },
    removalReason: {
      type: String,
      default: null
    }
  },
  {
    timestamps: true
  }
);

// SRS 4.25: only one active bid per seller per request
bidSchema.index(
  { request: 1, seller: 1 },
  { unique: true, partialFilterExpression: { status: 'Active' } }
);

export const Bid = mongoose.model('Bid', bidSchema);
