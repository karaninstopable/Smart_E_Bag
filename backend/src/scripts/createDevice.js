// Usage: node src/scripts/createDevice.js BAG-101
import 'dotenv/config';
import mongoose from 'mongoose';
import { registerDevice } from '../services/device.service.js';

const deviceId = process.argv[2] || 'BAG-101';
await mongoose.connect(process.env.MONGO_URI);
try {
  const { secret } = await registerDevice(deviceId);
  console.log(`\nDevice ${deviceId.toUpperCase()} registered.\nSECRET (shown once): ${secret}\n`);
} catch (err) {
  console.error(err.message);
}
await mongoose.disconnect();
