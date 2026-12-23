import mongoose from 'mongoose';

const systemSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'global',
      unique: true
    },
    defaultBiddingDays: {
      type: Number,
      default: 7,
      min: [1, 'Default bidding period must be at least 1 day'],
      max: [60, 'Default bidding period cannot exceed 60 days']
    },
    demoWalletMaxTopup: {
      type: Number,
      default: 100000,
      min: [100, 'Minimum top-up cap is 100 PKR'],
      max: [1000000, 'Maximum top-up cap is 1,000,000 PKR']
    },
    allowGuestBrowsing: {
      type: Boolean,
      default: true
    }
  },
  { timestamps: true }
);

export const SystemSettings = mongoose.model('SystemSettings', systemSettingsSchema);
