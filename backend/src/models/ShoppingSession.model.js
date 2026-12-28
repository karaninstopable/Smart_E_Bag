import mongoose, { Schema } from 'mongoose';

const cartItemSchema = new Schema({
  product: {
    type: Schema.Types.ObjectId,
    ref: 'Product',
    required: true
  },
  rfidTag: {
    type: String,
    required: true,
    index: true
  },
  addedAt: {
    type: Date,
    default: Date.now
  }
});

const shoppingSessionSchema = new Schema(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    status: {
      type: String,
      enum: ['active', 'completed', 'abandoned'],
      default: 'active'
    },
    bagId: {
      type: String,
      required: true,
      index: true
    },
    items: [cartItemSchema],
    totalAmount: {
      type: Number,
      default: 0
    },
    // While a Razorpay payment for this bag is open the cart is frozen, so the
    // amount the customer pays always matches what is in the bag.
    paymentLockedUntil: { type: Date }
  },
  {
    timestamps: true
  }
);

// Calculate total before saving
shoppingSessionSchema.pre('save', async function(next) {
  if (this.isModified('items')) {
    // Populate product details to calculate total
    await this.populate('items.product', 'price');
    
    this.totalAmount = this.items.reduce((total, item) => {
      // Depending on whether it's fully populated or not
      const price = item.product.price || 0;
      return total + price;
    }, 0);
  }
  next();
});

export const ShoppingSession = mongoose.model('ShoppingSession', shoppingSessionSchema);
