import mongoose from 'mongoose';

const followSchema = new mongoose.Schema(
  {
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
    }
  },
  {
    timestamps: true
  }
);

followSchema.index({ buyer: 1, seller: 1 }, { unique: true });

export const Follow = mongoose.model('Follow', followSchema);
