import mongoose, { Schema } from 'mongoose';

const transactionSchema = new Schema(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    wallet: {
      type: Schema.Types.ObjectId,
      ref: 'Wallet',
      required: true
    },
    type: {
      type: String,
      enum: ['topup', 'purchase', 'refund'],
      required: true
    },
    amount: {
      type: Number,
      required: true
    },
    paymentMethod: {
      type: String,
      enum: ['card', 'upi', 'netbanking', 'wallet_internal', 'mock_gateway', 'razorpay'],
      default: 'mock_gateway'
    },
    status: {
      type: String,
      enum: ['pending', 'completed', 'failed'],
      default: 'completed'
    },
    description: {
      type: String,
      default: ''
    },
    // Payment gateway reconciliation (Razorpay). gatewayPaymentId is unique so one
    // payment can never credit the wallet twice.
    session: { type: Schema.Types.ObjectId, ref: 'ShoppingSession' }, // set for direct (Razorpay) checkout payments
    order: { type: Schema.Types.ObjectId, ref: 'Order' }, // set once the order has been created for this payment
    gateway: { type: String },
    gatewayOrderId: { type: String, index: true, sparse: true },
    gatewayPaymentId: { type: String, unique: true, sparse: true },
    referenceId: {
      type: String,
      default: () => 'TXN-' + Math.floor(100000000 + Math.random() * 900000000)
    }
  },
  {
    timestamps: true
  }
);

export const Transaction = mongoose.model('Transaction', transactionSchema);
