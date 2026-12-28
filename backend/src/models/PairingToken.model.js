import mongoose, { Schema } from 'mongoose';

// One-time, short-lived token encoded in the QR shown on the device OLED.
// Scanning it with a logged-in phone binds that user to the bag.
const pairingTokenSchema = new Schema({
  token: {
    type: String,
    required: true,
    unique: true
  },
  deviceId: {
    type: String,
    required: true,
    index: true
  },
  status: {
    type: String,
    enum: ['pending', 'claimed', 'expired'],
    default: 'pending'
  },
  user: {
    type: Schema.Types.ObjectId,
    ref: 'User'
  },
  session: {
    type: Schema.Types.ObjectId,
    ref: 'ShoppingSession'
  },
  expiresAt: {
    type: Date,
    required: true
  }
});

// MongoDB removes the document automatically 10 minutes after expiry.
pairingTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 600 });

export const PairingToken = mongoose.model('PairingToken', pairingTokenSchema);
