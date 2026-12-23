import mongoose from 'mongoose';

const customRequestSchema = new mongoose.Schema(
  {
    buyer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    title: {
      type: String,
      required: [true, 'Request title is required'],
      trim: true
    },
    description: {
      type: String,
      required: [true, 'Please describe your request'],
      trim: true
    },
    occasion: {
      type: String,
      required: [true, 'Occasion is required'],
      trim: true
    },
    size: {
      type: String,
      required: [true, 'Size / servings is required'],
      trim: true
    },
    flavor: {
      type: String,
      required: [true, 'Flavor preference is required'],
      trim: true
    },
    budget: {
      type: Number,
      required: [true, 'Budget is required'],
      min: [1, 'Budget must be a positive number']
    },
    requiredDate: {
      type: Date,
      required: [true, 'Required date is required']
    },
    biddingDeadline: {
      type: Date,
      required: [true, 'Bidding deadline is required']
    },
    referenceImages: {
      type: [String],
      default: []
    },
    status: {
      type: String,
      enum: ['Open', 'Closed', 'Removed'],
      default: 'Open',
      index: true
    },
    acceptedBid: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Bid',
      default: null
    },
    convertedOrder: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      default: null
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

export const CustomRequest = mongoose.model('CustomRequest', customRequestSchema);
