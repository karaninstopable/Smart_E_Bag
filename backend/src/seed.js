import dotenv from 'dotenv';
import connectDB from './config/db.js';
import { Product } from './models/Product.model.js';
import mongoose from 'mongoose';
import { extraProducts } from './data/extraProducts.js';

dotenv.config();

const sampleProducts = [
  {
    name: 'Wireless Smart Headphones',
    description: 'Active noise-canceling over-ear headphones with 30-hour battery life and spatial audio.',
    category: 'Electronics',
    brand: 'Sony',
    price: 4999.00,
    compareAtPrice: 6999.00,
    images: [{ url: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80' }],
    stock: 15,
    isPublished: true,
    rfidTags: ['TAG-HEADPHONES-001', 'TAG-12345']
  },
  {
    name: 'Organic Stainless Water Bottle',
    description: '1 Litre double-wall vacuum insulated stainless steel water bottle. Keeps drinks cold for 24 hours.',
    category: 'Home & Kitchen',
    brand: 'Hydro',
    price: 799.00,
    compareAtPrice: 1199.00,
    images: [{ url: 'https://images.unsplash.com/photo-1602143407151-7111542de6e8?auto=format&fit=crop&w=800&q=80' }],
    stock: 50,
    isPublished: true,
    rfidTags: ['TAG-BOTTLE-002']
  },
  {
    name: 'Smart Fitness Tracker Watch',
    description: 'Waterproof AMOLED smartwatch with continuous heart rate, SpO2, and sleep tracking.',
    category: 'Electronics',
    brand: 'FitTech',
    price: 2499.00,
    compareAtPrice: 3499.00,
    images: [{ url: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80' }],
    stock: 25,
    isPublished: true,
    rfidTags: ['TAG-WATCH-003']
  },
  {
    name: 'Ergonomic Wireless Mouse',
    description: 'Precision Bluetooth wireless mouse with customizable buttons and ultra-fast scrolling.',
    category: 'Electronics',
    brand: 'Logi',
    price: 1299.00,
    compareAtPrice: 1799.00,
    images: [{ url: 'https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?auto=format&fit=crop&w=800&q=80' }],
    stock: 30,
    isPublished: true,
    rfidTags: ['TAG-MOUSE-004']
  },
  {
    name: 'Portable Bluetooth Speaker',
    description: '360-degree immersive sound speaker with IPX7 waterproof rating and deep bass.',
    category: 'Electronics',
    brand: 'JBL',
    price: 3499.00,
    compareAtPrice: 4499.00,
    images: [{ url: 'https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?auto=format&fit=crop&w=800&q=80' }],
    stock: 20,
    isPublished: true,
    rfidTags: ['TAG-SPEAKER-005']
  },
  {
    name: 'Smart RFID Leather Backpack',
    description: 'Water-resistant laptop backpack with RFID-blocking security pocket and USB charging port.',
    category: 'Fashion & Accessories',
    brand: 'TravelMax',
    price: 4299.00,
    compareAtPrice: 5499.00,
    images: [{ url: 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=800&q=80' }],
    stock: 18,
    isPublished: true,
    rfidTags: ['TAG-BAG-006']
  }
];

const seedDB = async () => {
  try {
    await connectDB();
    
    // Clear existing products
    await Product.deleteMany({});
    console.log('Cleared existing products.');

    // Insert sample products
    const createdProducts = await Product.insertMany([...sampleProducts, ...extraProducts]);
    console.log(`Successfully seeded ${createdProducts.length} sample products with INR prices into MongoDB!`);
    
    process.exit(0);
  } catch (error) {
    console.error('Seeding error:', error);
    process.exit(1);
  }
};

seedDB();
