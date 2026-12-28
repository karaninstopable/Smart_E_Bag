import { Order } from '../models/Order.model.js';
import { ShoppingSession } from '../models/ShoppingSession.model.js';
import { Product } from '../models/Product.model.js';
import { User } from '../models/User.model.js';

export const getStoreAnalytics = async () => {
  const [totalOrders, totalRevenueResult, activeSessions, totalProducts, totalUsers] = await Promise.all([
    Order.countDocuments(),
    Order.aggregate([{ $group: { _id: null, total: { $sum: '$totalAmount' } } }]),
    ShoppingSession.countDocuments({ status: 'active' }),
    Product.countDocuments(),
    User.countDocuments({ role: 'customer' })
  ]);

  const totalRevenue = totalRevenueResult[0]?.total || 0;

  return {
    totalOrders,
    totalRevenue,
    activeSessions,
    totalProducts,
    totalUsers
  };
};

/**
 * Real sales figures for the shop owner from completed orders (last `days` days).
 * COGS uses each product's costPrice; products without one are estimated at
 * 70% of the selling price and flagged via `cogsEstimated`.
 */
const ESTIMATED_COST_RATIO = 0.7;

export const getSalesSummary = async (days = 30) => {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const match = { orderStatus: 'completed', createdAt: { $gte: since } };

  const [orders, perProduct] = await Promise.all([
    Order.countDocuments(match),
    Order.aggregate([
      { $match: match },
      { $unwind: '$items' },
      { $lookup: { from: 'products', localField: 'items.product', foreignField: '_id', as: 'p' } },
      {
        $addFields: {
          qty: { $ifNull: ['$items.quantity', 1] },
          cost: { $arrayElemAt: ['$p.costPrice', 0] }
        }
      },
      {
        $group: {
          _id: '$items.product',
          name: { $first: '$items.name' },
          qty: { $sum: '$qty' },
          revenue: { $sum: { $multiply: ['$items.price', '$qty'] } },
          cogs: {
            $sum: {
              $multiply: [{ $ifNull: ['$cost', { $multiply: ['$items.price', ESTIMATED_COST_RATIO] }] }, '$qty']
            }
          },
          estimated: { $max: { $cond: [{ $gt: ['$cost', null] }, 0, 1] } }
        }
      },
      { $sort: { revenue: -1 } }
    ])
  ]);

  const round = (n) => Number(n.toFixed(2));
  const revenue = perProduct.reduce((a, p) => a + p.revenue, 0);
  const cogs = perProduct.reduce((a, p) => a + p.cogs, 0);

  return {
    days,
    orders,
    itemsSold: perProduct.reduce((a, p) => a + p.qty, 0),
    revenue: round(revenue),
    cogs: round(cogs),
    grossProfit: round(revenue - cogs),
    cogsEstimated: perProduct.some((p) => p.estimated === 1),
    topProducts: perProduct.slice(0, 5).map((p) => ({
      name: p.name, qty: p.qty, revenue: round(p.revenue), profit: round(p.revenue - p.cogs)
    }))
  };
};

/**
 * Owner view: every purchase in the store, newest first, with who bought it and on which bag.
 */
export const getAllOrders = async (limit = 200) => {
  return Order.find()
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate('user', 'name phone email')
    .lean();
};

export const getActiveSessions = async () => {
  return await ShoppingSession.find({ status: 'active' })
    .populate('user', 'name email')
    .populate('items.product', 'name price category')
    .sort({ updatedAt: -1 });
};
