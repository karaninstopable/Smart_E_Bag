import asyncHandler from '../utils/asyncHandler.js';
import ApiResponse from '../utils/ApiResponse.js';
import * as productService from '../services/product.service.js';

/**
 * @desc    Get all published products with filtering & pagination
 * @route   GET /api/products
 * @access  Public
 */
export const getProducts = asyncHandler(async (req, res) => {
    const result = await productService.getAllProducts(req.query);
    res.status(200).json(new ApiResponse(200, result, 'Products retrieved successfully'));
});

/**
 * @desc    Get single product by ID
 * @route   GET /api/products/:id
 * @access  Public
 */
export const getProduct = asyncHandler(async (req, res) => {
    const product = await productService.getProductById(req.params.id);
    res.status(200).json(new ApiResponse(200, product, 'Product retrieved successfully'));
});

/**
 * @desc    Create a new product
 * @route   POST /api/products
 * @access  Private/Admin
 */
export const createProduct = asyncHandler(async (req, res) => {
    const product = await productService.createProduct(req.body);
    res.status(201).json(new ApiResponse(201, product, 'Product created successfully'));
});

/**
 * @desc    Update a product
 * @route   PUT /api/products/:id
 * @access  Private/Admin
 */
export const updateProduct = asyncHandler(async (req, res) => {
    const product = await productService.updateProduct(req.params.id, req.body);
    res.status(200).json(new ApiResponse(200, product, 'Product updated successfully'));
});

/**
 * @desc    Delete a product
 * @route   DELETE /api/products/:id
 * @access  Private/Admin
 */
export const deleteProduct = asyncHandler(async (req, res) => {
    await productService.deleteProduct(req.params.id);
    res.status(200).json(new ApiResponse(200, null, 'Product deleted successfully'));
});
