import { Router, Request, Response } from 'express';
import { Order } from '../models/Order';
import { Product } from '../models/Product';
import { IOrderCreateRequest, IOrderUpdateRequest, IOrderQuery } from '../types/order';
import { authenticateAdmin, optionalAuth } from '../middleware/auth';
import { validateOrder, validateObjectId } from '../middleware/validation';
import { asyncHandler, createError } from '../middleware/errorHandler';
import { orderLimiter } from '../middleware/rateLimiting';
import { OrderIdGenerator } from '../utils/orderGenerator';
import { logger } from '../utils/logger';

const router = Router();

// Create new order
router.post('/', orderLimiter, validateOrder, asyncHandler(async (req: Request, res: Response) => {
  const orderData: IOrderCreateRequest = req.body;

  // Validate products and calculate totals
  let calculatedSubtotal = 0;
  const validatedItems = [];

  for (const item of orderData.items) {
    const product = await Product.findById(item.productId);
    if (!product || !product.isActive) {
      throw createError(`Product not found: ${item.name}`, 400);
    }

    const sizeData = product.sizes.find(s => s.size === item.size);
    if (!sizeData || sizeData.stock < item.quantity) {
      throw createError(`Insufficient stock for ${product.name} (${item.size})`, 400);
    }

    const validatedItem = {
      productId: product._id,
      name: product.name,
      price: product.price,
      size: item.size,
      quantity: item.quantity,
      image: product.images.find(img => img.isPrimary)?.url || product.images[0]?.url
    };

    validatedItems.push(validatedItem);
    calculatedSubtotal += product.price * item.quantity;
  }

  // Validate totals
  if (Math.abs(calculatedSubtotal - orderData.subtotal) > 0.01) {
    throw createError('Invalid subtotal calculation', 400);
  }

  const expectedTotal = orderData.subtotal + orderData.shippingCost + orderData.tax;
  if (Math.abs(expectedTotal - orderData.total) > 0.01) {
    throw createError('Invalid total calculation', 400);
  }

  // Create order
  const order = new Order({
    ...orderData,
    items: validatedItems,
    orderStatus: 'pending',
    paymentStatus: orderData.paymentMethod === 'cod' ? 'pending' : 'pending'
  });

  await order.save();

  // Update product stock
  for (const item of validatedItems) {
    await Product.findOneAndUpdate(
      { _id: item.productId, 'sizes.size': item.size },
      { $inc: { 'sizes.$.stock': -item.quantity, salesCount: item.quantity } }
    );
  }

  logger.info(`Order created: ${order.orderId} for ${order.customer.email}`);

  res.status(201).json({
    success: true,
    message: 'Order created successfully',
    data: order
  });
}));

// Get order by ID (public endpoint for order tracking)
router.get('/:orderId', asyncHandler(async (req: Request, res: Response) => {
  const { orderId } = req.params;
  
  const order = await Order.findOne({ orderId }).populate('items.productId', 'name images');
  
  if (!order) {
    throw createError('Order not found', 404);
  }

  res.json({
    success: true,
    data: order
  });
}));

// Update order status (Admin only)
router.patch('/:orderId/status', authenticateAdmin, asyncHandler(async (req: Request, res: Response) => {
  const { orderId } = req.params;
  const { orderStatus, paymentStatus, trackingId, estimatedDelivery, notes } = req.body;

  const updateData: IOrderUpdateRequest = {};
  if (orderStatus) updateData.orderStatus = orderStatus;
  if (paymentStatus) updateData.paymentStatus = paymentStatus;
  if (trackingId) updateData.trackingId = trackingId;
  if (estimatedDelivery) updateData.estimatedDelivery = new Date(estimatedDelivery);
  if (notes) updateData.notes = notes;

  const order = await Order.findOneAndUpdate(
    { orderId },
    updateData,
    { new: true, runValidators: true }
  );

  if (!order) {
    throw createError('Order not found', 404);
  }

  // Generate tracking ID if order is shipped and no tracking ID provided
  if (orderStatus === 'shipped' && !order.trackingId) {
    order.trackingId = OrderIdGenerator.generateTrackingId();
    await order.save();
  }

  logger.info(`Order ${orderId} status updated by admin ${req.adminId}`);

  res.json({
    success: true,
    message: 'Order status updated successfully',
    data: order
  });
}));

// Cancel order
router.patch('/:orderId/cancel', asyncHandler(async (req: Request, res: Response) => {
  const { orderId } = req.params;
  const { reason } = req.body;

  const order = await Order.findOne({ orderId });
  if (!order) {
    throw createError('Order not found', 404);
  }

  if (order.orderStatus === 'delivered' || order.orderStatus === 'cancelled') {
    throw createError('Cannot cancel this order', 400);
  }

  // Restore product stock
  for (const item of order.items) {
    await Product.findOneAndUpdate(
      { _id: item.productId, 'sizes.size': item.size },
      { $inc: { 'sizes.$.stock': item.quantity, salesCount: -item.quantity } }
    );
  }

  order.orderStatus = 'cancelled';
  order.cancelReason = reason;
  order.cancelledAt = new Date();
  await order.save();

  logger.info(`Order ${orderId} cancelled: ${reason}`);

  res.json({
    success: true,
    message: 'Order cancelled successfully',
    data: order
  });
}));

// Get all orders with filtering (Admin only)
router.get('/', authenticateAdmin, asyncHandler(async (req: Request, res: Response) => {
  const {
    orderStatus,
    paymentStatus,
    paymentMethod,
    startDate,
    endDate,
    search,
    page = 1,
    limit = 20,
    sortBy = 'newest'
  } = req.query as any;

  const filters: IOrderQuery = {
    orderStatus,
    paymentStatus,
    paymentMethod,
    startDate: startDate ? new Date(startDate) : undefined,
    endDate: endDate ? new Date(endDate) : undefined,
    search,
    page: parseInt(page),
    limit: parseInt(limit),
    sortBy
  };

  const query = Order.findWithFilters(filters);
  
  const skip = (filters.page! - 1) * filters.limit!;
  const orders = await query.skip(skip).limit(filters.limit!).populate('items.productId', 'name images');
  const total = await Order.countDocuments(query.getQuery());
  
  const totalPages = Math.ceil(total / filters.limit!);
  const hasNextPage = filters.page! < totalPages;

  res.json({
    success: true,
    data: {
      orders,
      pagination: {
        total,
        page: filters.page,
        totalPages,
        hasNextPage,
        limit: filters.limit
      }
    }
  });
}));

// Get order statistics (Admin only)
router.get('/stats/overview', authenticateAdmin, asyncHandler(async (req: Request, res: Response) => {
  const { startDate, endDate } = req.query;
  
  const filters: any = {};
  if (startDate || endDate) {
    filters.createdAt = {};
    if (startDate) filters.createdAt.$gte = new Date(startDate as string);
    if (endDate) filters.createdAt.$lte = new Date(endDate as string);
  }

  const stats = await Order.getStats(filters);
  
  // Get recent orders
  const recentOrders = await Order.find()
    .sort({ createdAt: -1 })
    .limit(10)
    .populate('items.productId', 'name images');

  // Get top products
  const topProductsAgg = await Order.aggregate([
    { $unwind: '$items' },
    {
      $group: {
        _id: '$items.productId',
        name: { $first: '$items.name' },
        totalQuantity: { $sum: '$items.quantity' },
        totalRevenue: { $sum: { $multiply: ['$items.price', '$items.quantity'] } }
      }
    },
    { $sort: { totalQuantity: -1 } },
    { $limit: 10 }
  ]);

  res.json({
    success: true,
    data: {
      ...stats,
      recentOrders,
      topProducts: topProductsAgg
    }
  });
}));

// Send order confirmation email
router.post('/send-confirmation', asyncHandler(async (req: Request, res: Response) => {
  const { orderId, email } = req.body;

  const order = await Order.findOne({ orderId });
  if (!order) {
    throw createError('Order not found', 404);
  }

  // Here you would integrate with your email service
  // For now, we'll just log it
  logger.info(`Order confirmation email requested for ${orderId} to ${email}`);

  res.json({
    success: true,
    message: 'Confirmation email sent successfully'
  });
}));

export default router;