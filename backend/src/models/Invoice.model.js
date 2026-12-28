import mongoose, { Schema } from 'mongoose';

const invoiceSchema = new Schema(
  {
    invoiceNumber: {
      type: String,
      required: true,
      unique: true,
      default: () => 'INV-' + new Date().getFullYear() + '-' + Math.floor(100000 + Math.random() * 900000)
    },
    order: {
      type: Schema.Types.ObjectId,
      ref: 'Order',
      required: true,
      unique: true
    },
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    customerName: { type: String, required: true },
    customerEmail: { type: String, required: true },
    items: [
      {
        name: { type: String, required: true },
        price: { type: Number, required: true },
        quantity: { type: Number, default: 1 },
        rfidTag: { type: String }
      }
    ],
    subtotal: { type: Number, required: true },
    tax: { type: Number, required: true, default: 0 },
    totalAmount: { type: Number, required: true },
    paymentMethod: { type: String, default: 'Digital Wallet' },
    status: { type: String, default: 'PAID' }
  },
  {
    timestamps: true
  }
);

export const Invoice = mongoose.model('Invoice', invoiceSchema);
