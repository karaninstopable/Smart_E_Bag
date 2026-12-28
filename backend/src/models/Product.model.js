import mongoose, { Schema } from 'mongoose';

const productSchema = new Schema(
  {
    name: {
      type: String,
      required: [true, 'Product name is required'],
      trim: true,
      maxlength: [100, 'Product name cannot exceed 100 characters']
    },
    description: {
      type: String,
      required: [true, 'Product description is required'],
      maxlength: [1000, 'Description cannot exceed 1000 characters']
    },
    category: {
      type: String,
      required: [true, 'Product category is required'],
      index: true
    },
    brand: {
      type: String,
      default: 'Unknown'
    },
    price: {
      type: Number,
      required: [true, 'Product price is required'],
      min: [0, 'Price cannot be negative']
    },
    costPrice: {
      type: Number,
      min: [0, 'Cost price cannot be negative']
    },
    compareAtPrice: {
      type: Number,
      min: [0, 'Compare at price cannot be negative']
    },
    images: [
      {
        url: { type: String, required: true },
        publicId: { type: String } // For cloudinary or similar
      }
    ],
    stock: {
      type: Number,
      required: [true, 'Stock quantity is required'],
      min: [0, 'Stock cannot be negative'],
      default: 0
    },
    isPublished: {
      type: Boolean,
      default: true
    },
    // Future-proofing for the RFID module (Module 4)
    rfidTags: [
      {
        type: String,
        index: true
      }
    ]
  },
  {
    timestamps: true
  }
);

// Indexes for search and filtering
productSchema.index({ name: 'text', description: 'text' });
productSchema.index({ price: 1 });

export const Product = mongoose.model('Product', productSchema);
