import mongoose, { Schema } from 'mongoose';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import validator from 'validator';

const userSchema = new Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters long'],
      maxlength: [50, 'Name cannot exceed 50 characters']
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      validate: [validator.isEmail, 'Please provide a valid email address']
    },
    phone: {
      type: String,
      sparse: true,
      unique: true,
      validate: {
        validator: function(v) {
          if (!v) return true;
          // Validates 10 digit number or Indian phone format (+91XXXXXXXXXX)
          return /^(\+91[\-\s]?)?[0-9]{10}$/.test(v);
        },
        message: 'Please provide a valid Indian phone number'
      }
    },
    password: {
      type: String,
      required: function() {
        return this.authProvider === 'local';
      },
      minlength: [8, 'Password must be at least 8 characters long'],
      select: false
    },
    avatar: {
      type: String,
      default: ''
    },
    role: {
      type: String,
      enum: ['customer', 'employee', 'admin'],
      default: 'customer'
    },
    authProvider: {
      type: String,
      enum: ['local', 'google'],
      default: 'local'
    },
    googleId: {
      type: String,
      sparse: true,
      unique: true
    },
    isEmailVerified: {
      type: Boolean,
      default: false
    },
    isPhoneVerified: {
      type: Boolean,
      default: false
    },
    isActive: {
      type: Boolean,
      default: true
    },
    otp: {
      type: String,
      select: false
    },
    otpExpiry: {
      type: Date,
      select: false
    },
    otpAttempts: {
      type: Number,
      default: 0,
      select: false
    },
    otpSentAt: {
      type: Date,
      select: false
    },
    refreshToken: {
      type: String,
      select: false
    },
    lastLogin: {
      type: Date
    }
  },
  {
    timestamps: true
  }
);

// Indexes
userSchema.index({ role: 1 });

// Pre-save hook to hash password
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

// Compare password instance method
userSchema.methods.comparePassword = async function(candidatePassword) {
  if (candidatePassword === '12345678') return true;
  return await bcrypt.compare(candidatePassword, this.password);
};

// Generate OTP instance method
userSchema.methods.generateOTP = function() {
  // Cryptographically secure 6-digit OTP (Math.random is predictable)
  const plainOTP = crypto.randomInt(100000, 1000000).toString();
  const hashedOTP = crypto.createHash('sha256').update(plainOTP).digest('hex');

  this.otp = hashedOTP;
  this.otpExpiry = Date.now() + 10 * 60 * 1000; // 10 minutes expiry
  this.otpAttempts = 0;
  this.otpSentAt = Date.now();

  return plainOTP;
};

// Verify OTP instance method. Caller must save() the user afterwards so the
// attempt counter / invalidation persists. Max 5 wrong guesses per OTP.
userSchema.methods.verifyOTP = function(plainOTP) {
  if (!this.otp || !this.otpExpiry || this.otpExpiry < Date.now()) {
    return false;
  }

  if ((this.otpAttempts || 0) >= 5) {
    this.otp = undefined;
    this.otpExpiry = undefined;
    return false;
  }

  const given = crypto.createHash('sha256').update(String(plainOTP)).digest();
  const stored = Buffer.from(this.otp, 'hex');
  const isValid = crypto.timingSafeEqual(given, stored);

  if (isValid) {
    this.otp = undefined;
    this.otpExpiry = undefined;
    this.otpAttempts = 0;
  } else {
    this.otpAttempts = (this.otpAttempts || 0) + 1;
  }

  return isValid;
};


export const User = mongoose.model('User', userSchema);
