import mongoose, { Schema } from 'mongoose';

const orderItemSchema = new Schema({
  product: {
    type: Schema.Types.ObjectId,
    ref: 'Product',
    required: true
  },
  name: { type: String, required: true },
  price: { type: Number, required: true },
  rfidTag: { type: String, required: true },
  quantity: { type: Number, default: 1 }
});

const orderSchema = new Schema(
  {
    orderNumber: {
      type: String,
      required: true,
      unique: true,
      default: () => 'ORD-' + Math.floor(10000000 + Math.random() * 90000000)
    },
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    bagId: {
      type: String,
      required: true
    },
    items: [orderItemSchema],
    subtotal: { type: Number, required: true },
    tax: { type: Number, required: true, default: 0 },
    totalAmount: { type: Number, required: true },
    paymentStatus: {
      type: String,
      enum: ['pending', 'paid', 'failed'],
      default: 'paid'
    },
    paymentMethod: {
      type: String,
      default: 'Smart Wallet'
    },
    orderStatus: {
      type: String,
      enum: ['completed', 'cancelled'],
      default: 'completed'
    },
    invoiceNumber: {
      type: String
    }
  },
  {
    timestamps: true
  }
);

export const Order = mongoose.model('Order', orderSchema);
