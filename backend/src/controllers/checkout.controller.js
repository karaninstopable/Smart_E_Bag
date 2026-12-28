import asyncHandler from '../utils/asyncHandler.js';
import ApiResponse from '../utils/ApiResponse.js';
import * as checkoutService from '../services/checkout.service.js';
import { buildInvoicePdf } from '../services/invoicePdf.service.js';

export const checkout = asyncHandler(async (req, res) => {
  const { bagId } = req.body;
  if (!bagId) {
    return res.status(400).json(new ApiResponse(400, null, 'bagId is required for checkout'));
  }

  const result = await checkoutService.processCheckout(req.user._id, bagId);
  res.status(200).json(new ApiResponse(200, result, 'Checkout completed successfully!'));
});

export const getOrders = asyncHandler(async (req, res) => {
  const orders = await checkoutService.getUserOrders(req.user._id);
  res.status(200).json(new ApiResponse(200, orders, 'Orders fetched successfully'));
});

export const getOrder = asyncHandler(async (req, res) => {
  const result = await checkoutService.getOrderDetails(req.user._id, req.params.id);
  res.status(200).json(new ApiResponse(200, result, 'Order details fetched successfully'));
});

// Option 2: pay this bag with Razorpay (UPI / card / net banking), wallet untouched
export const createCardOrder = asyncHandler(async (req, res) => {
  const { bagId } = req.body;
  if (!bagId) return res.status(400).json(new ApiResponse(400, null, 'bagId is required'));
  const result = await checkoutService.createCardCheckoutOrder(req.user._id, bagId);
  res.status(201).json(new ApiResponse(201, result, 'Payment order created'));
});

export const verifyCardPayment = asyncHandler(async (req, res) => {
  const result = await checkoutService.verifyCardCheckout(req.user._id, req.body);
  res.status(200).json(new ApiResponse(200, result, 'Payment confirmed. Checkout completed!'));
});

export const cancelCardPayment = asyncHandler(async (req, res) => {
  const result = await checkoutService.cancelCardCheckout(req.user._id, req.body.bagId);
  res.status(200).json(new ApiResponse(200, result, 'Payment cancelled'));
});

// GET /api/checkout/orders/:id/invoice  -> PDF download (owner of the order only)
export const downloadInvoice = asyncHandler(async (req, res) => {
  const { order, invoice } = await checkoutService.getOrderDetails(req.user._id, req.params.id);
  if (!invoice) {
    return res.status(404).json(new ApiResponse(404, null, 'Invoice not found'));
  }
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="invoice-${invoice.invoiceNumber}.pdf"`);
  buildInvoicePdf(invoice, order).pipe(res);
});
