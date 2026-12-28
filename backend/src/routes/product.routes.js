import { Router } from 'express';
import {
  getProducts,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct
} from '../controllers/product.controller.js';
import { protect, authorize } from '../middleware/auth.middleware.js';

const router = Router();

// Public routes
router.get('/', getProducts);
router.get('/:id', getProduct);

// Admin-only routes for inventory management
router.post('/', protect, authorize('admin', 'employee'), createProduct);
router.put('/:id', protect, authorize('admin', 'employee'), updateProduct);
router.delete('/:id', protect, authorize('admin'), deleteProduct);

export default router;
