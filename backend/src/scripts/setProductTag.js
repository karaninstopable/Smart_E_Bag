// Attach real RFID tag UIDs (read with the bag's TAG READER mode) to an existing product.
// Usage: node src/scripts/setProductTag.js "Ball Pen" 04A1B2C3 04D4E5F6
//   - each physical item needs its own tag; list several UIDs for several units of the same product
//   - a UID is removed from any other product first, so one tag never points at two products
//   - add --replace to drop the product's old placeholder tags (e.g. TAG-PEN-013)
import 'dotenv/config';
import mongoose from 'mongoose';
import { Product } from '../models/Product.model.js';

const args = process.argv.slice(2);
const replace = args.includes('--replace');
const [name, ...rest] = args.filter((a) => a !== '--replace');
const uids = rest.map((u) => u.trim().toUpperCase()).filter(Boolean);

if (!name || uids.length === 0) {
  console.error('Usage: node src/scripts/setProductTag.js "<product name>" <UID> [UID ...] [--replace]');
  process.exit(1);
}

await mongoose.connect(process.env.MONGO_URI);
try {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const matches = await Product.find({ name: new RegExp(`^${escaped}$`, 'i') });
  if (matches.length !== 1) {
    console.error(matches.length ? `"${name}" matches ${matches.length} products, be more specific.` : `No product named "${name}".`);
  } else {
    const product = matches[0];
    await Product.updateMany({ rfidTags: { $in: uids }, _id: { $ne: product._id } }, { $pull: { rfidTags: { $in: uids } } });
    const base = replace ? [] : product.rfidTags || [];
    product.rfidTags = [...new Set([...base, ...uids])];
    await product.save();
    console.log(`${product.name} (Rs ${product.price}) now has tags: ${product.rfidTags.join(', ')}`);
  }
} catch (err) {
  console.error(err.message);
}
await mongoose.disconnect();
