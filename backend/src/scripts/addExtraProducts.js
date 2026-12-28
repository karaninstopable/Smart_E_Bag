/**
 * Adds the low-priced demo products to the database WITHOUT deleting anything.
 * Safe to run more than once (matches on product name).
 *   node src/scripts/addExtraProducts.js
 */
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import connectDB from '../config/db.js';
import { Product } from '../models/Product.model.js';
import { extraProducts } from '../data/extraProducts.js';

dotenv.config();

const run = async () => {
  await connectDB();
  let added = 0;
  for (const p of extraProducts) {
    const exists = await Product.findOne({ name: p.name });
    if (exists) continue;
    await Product.create(p);
    added += 1;
    console.log(`  + ${p.name}  Rs ${p.price}  ${p.rfidTags[0]}`);
  }
  console.log(`Added ${added} new product(s); ${extraProducts.length - added} already existed.`);
  await mongoose.disconnect();
};

run().catch((err) => {
  console.error('Failed:', err.message);
  process.exit(1);
});
