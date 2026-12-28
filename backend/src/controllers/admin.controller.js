import asyncHandler from '../utils/asyncHandler.js';
import ApiResponse from '../utils/ApiResponse.js';
import * as adminService from '../services/admin.service.js';
import { Order } from '../models/Order.model.js';
import { Invoice } from '../models/Invoice.model.js';
import { buildInvoicePdf } from '../services/invoicePdf.service.js';

export const getAnalytics = asyncHandler(async (req, res) => {
  const analytics = await adminService.getStoreAnalytics();
  res.status(200).json(new ApiResponse(200, analytics, 'Analytics loaded successfully'));
});

export const getLiveSessions = asyncHandler(async (req, res) => {
  const sessions = await adminService.getActiveSessions();
  res.status(200).json(new ApiResponse(200, sessions, 'Live sessions loaded successfully'));
});

export const getSalesSummary = asyncHandler(async (req, res) => {
  const days = Math.min(Math.max(parseInt(req.query.days, 10) || 30, 1), 365);
  const summary = await adminService.getSalesSummary(days);
  res.status(200).json(new ApiResponse(200, summary, 'Sales summary loaded successfully'));
});

export const getAllOrders = asyncHandler(async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 200, 1), 500);
  const orders = await adminService.getAllOrders(limit);
  res.status(200).json(new ApiResponse(200, orders, 'Orders loaded successfully'));
});

// Owner downloads the PDF invoice of any order
export const downloadOrderInvoice = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);
  const invoice = order && (await Invoice.findOne({ order: order._id }));
  if (!order || !invoice) {
    return res.status(404).json(new ApiResponse(404, null, 'Invoice not found'));
  }
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="invoice-${invoice.invoiceNumber}.pdf"`);
  buildInvoicePdf(invoice, order).pipe(res);
});
