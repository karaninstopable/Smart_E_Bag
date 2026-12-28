import mongoose, { Schema } from 'mongoose';

const walletSchema = new Schema(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true
    },
    balance: {
      type: Number,
      required: true,
      default: 10000.00, // Default ₹10,000 starting balance for easy testing
      min: [0, 'Wallet balance cannot be negative']
    },
    currency: {
      type: String,
      default: 'INR',
      uppercase: true
    },
    isActive: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: true
  }
);

export const Wallet = mongoose.model('Wallet', walletSchema);
