import jwt from 'jsonwebtoken';
import { User } from '../models/User.model.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';

// Middleware to protect routes by verifying JWT tokens
export const protect = asyncHandler(async (req, res, next) => {
  let token;

  // Extract the token from cookies or the Authorization header
  if (req.cookies && req.cookies.accessToken) {
    token = req.cookies.accessToken;
  } else if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  }

  // If no token is provided, the user is not authenticated
  if (!token) {
    throw new ApiError(401, 'Not authenticated. Please log in.');
  }

  try {
    // Verify the JWT token using the secret key
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Find the user associated with the decoded token ID, excluding the password field
    const user = await User.findById(decoded.id).select('-password');

    // If the user doesn't exist or their account is deactivated, deny access
    if (!user || !user.isActive) {
      throw new ApiError(401, 'User not found or account deactivated');
    }

    // Attach the authenticated user object to the request for use in subsequent middleware/controllers
    req.user = user;
    next();
  } catch (error) {
    // If token verification fails (e.g., expired or invalid token)
    throw new ApiError(401, 'Not authenticated. Invalid token.');
  }
});

// Middleware factory to authorize users based on their roles
export const authorize = (...roles) => {
  return (req, res, next) => {
    // Check if the authenticated user's role is in the allowed roles array
    if (!roles.includes(req.user.role)) {
      throw new ApiError(403, `Role '${req.user.role}' is not authorized to access this route`);
    }
    // If authorized, proceed to the next middleware/controller
    next();
  };
};
