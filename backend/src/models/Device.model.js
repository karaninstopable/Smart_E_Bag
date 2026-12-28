import mongoose, { Schema } from 'mongoose';

// A physical clip-on Smart E-Bag unit (ESP32 + RFID + OLED).
// The device proves who it is with a secret key; only a hash is stored,
// so a database leak does not expose working device credentials.
const deviceSchema = new Schema(
  {
    // Printed on the unit, e.g. "BAG-101". Same value as ShoppingSession.bagId.
    deviceId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true
    },
    secretHash: {
      type: String,
      required: true,
      select: false
    },
    status: {
      type: String,
      enum: ['idle', 'pairing', 'in-use', 'offline'],
      default: 'idle'
    },
    lastSeenAt: Date
  },
  { timestamps: true }
);

export const Device = mongoose.model('Device', deviceSchema);
