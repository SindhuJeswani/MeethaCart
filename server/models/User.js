import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [60, 'Name cannot exceed 60 characters']
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address']
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [8, 'The password must be at least 8 characters'],
      select: false // Exclude from queries by default for security
    },
    role: {
      type: String,
      enum: ['buyer', 'seller', 'admin'],
      default: 'buyer'
    },
    isVerified: {
      type: Boolean,
      default: false
    },
    preferredLanguage: {
      type: String,
      enum: ['English', 'Urdu'],
      default: 'English'
    },
    sellerStatus: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'blocked'],
      default: function () {
        return this.role === 'seller' ? 'pending' : 'approved';
      }
    },
    rejectionReason: {
      type: String,
      default: null
    },
    approvedAt: {
      type: Date,
      default: null
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    isBlocked: {
      type: Boolean,
      default: false
    },
    blockReason: {
      type: String,
      default: null
    },
    // Where a blocked seller returns to when unblocked
    statusBeforeBlock: {
      type: String,
      default: null
    },
    // When a new seller sent the store information; the admin is notified at that moment
    storeInfoSubmittedAt: {
      type: Date,
      default: null
    },
    phone: {
      type: String,
      trim: true,
      default: ''
    },
    bakeryName: {
      type: String,
      trim: true,
      default: ''
    },
    bakeryCategories: {
      type: [String],
      default: []
    },
    bio: {
      type: String,
      trim: true,
      maxlength: [500, 'Bio cannot exceed 500 characters'],
      default: ''
    },
    address: {
      type: String,
      trim: true,
      default: ''
    },
    storeAddress: {
      type: String,
      trim: true,
      default: ''
    },
    avatar: {
      type: String,
      default: ''
    }
  },
  {
    timestamps: true
  }
);

// A seller has one address: order and catalog screens read `address`, the store form saves `storeAddress`
userSchema.pre('save', function (next) {
  if (this.role === 'seller' && this.isModified('storeAddress')) this.address = this.storeAddress;
  next();
});

// Hash password before saving if modified
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

// Instance method to compare password
userSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

export const User = mongoose.model('User', userSchema);
