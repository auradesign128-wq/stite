import { Router, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { Admin } from '../models/Admin';
import { Order } from '../models/Order';
import { Product } from '../models/Product';
import { IAdminLoginRequest, IAdminCreateRequest, IJWTPayload } from '../types/admin';
import { authenticateAdmin, requireSuperAdmin } from '../middleware/auth';
import { validateAdminLogin, validateAdminCreate } from '../middleware/validation';
import { asyncHandler, createError } from '../middleware/errorHandler';
import { authLimiter } from '../middleware/rateLimiting';
import { logger } from '../utils/logger';

const router = Router();

// Admin login
router.post('/login', authLimiter, validateAdminLogin, asyncHandler(async (req: Request, res: Response) => {
  const { email, password }: IAdminLoginRequest = req.body;

  const admin = await Admin.findOne({ email, isActive: true }).select('+password');
  if (!admin) {
    throw createError('Invalid credentials', 401);
  }

  // Check if account is locked
  if (admin.isLocked()) {
    throw createError('Account temporarily locked due to too many failed login attempts', 423);
  }

  const isValidPassword = await admin.comparePassword(password);
  if (!isValidPassword) {
    await admin.incLoginAttempts();
    throw createError('Invalid credentials', 401);
  }

  // Reset login attempts on successful login
  if (admin.loginAttempts > 0) {
    await admin.updateOne({
      $unset: { loginAttempts: 1, lockUntil: 1 }
    });
  }

  // Update last login
  admin.lastLogin = new Date();
  await admin.save();

  // Generate tokens
  const payload: IJWTPayload = {
    adminId: admin._id.toString(),
    email: admin.email,
    role: admin.role
  };

  const token = jwt.sign(payload, process.env.JWT_SECRET!, { expiresIn: process.env.JWT_EXPIRES_IN || '24h' });
  const refreshToken = jwt.sign(
    { adminId: admin._id.toString(), tokenVersion: 1 },
    process.env.JWT_REFRESH_SECRET!,
    { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d' }
  );

  logger.info(`Admin login successful: ${admin.email}`);

  res.json({
    success: true,
    message: 'Login successful',
    data: {
      admin: {
        id: admin._id,
        email: admin.email,
        name: admin.name,
        role: admin.role,
        lastLogin: admin.lastLogin
      },
      token,
      refreshToken
    }
  });
}));

// Get current admin profile
router.get('/me', authenticateAdmin, asyncHandler(async (req: Request, res: Response) => {
  res.json({
    success: true,
    data: req.admin
  });
}));

// Get dashboard statistics
router.get('/stats', authenticateAdmin, asyncHandler(async (req: Request, res: Response) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const thisMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  
  // Get basic counts
  const [totalOrders, totalProducts, totalRevenue] = await Promise.all([
    Order.countDocuments(),
    Product.countDocuments({ isActive: true }),
    Order.aggregate([
      { $match: { paymentStatus: 'completed' } },
      { $group: { _id: null, total: { $sum: '$total' } } }
    ])
  ]);

  // Get today's stats
  const [ordersToday, revenueToday] = await Promise.all([
    Order.countDocuments({ createdAt: { $gte: today } }),
    Order.aggregate([
      { $match: { createdAt: { $gte: today }, paymentStatus: 'completed' } },
      { $group: { _id: null, total: { $sum: '$total' } } }
    ])
  ]);

  // Get this month's stats
  const [ordersThisMonth, revenueThisMonth] = await Promise.all([
    Order.countDocuments({ createdAt: { $gte: thisMonth } }),
    Order.aggregate([
      { $match: { createdAt: { $gte: thisMonth }, paymentStatus: 'completed' } },
      { $group: { _id: null, total: { $sum: '$total' } } }
    ])
  ]);

  // Get recent orders
  const recentOrders = await Order.find()
    .sort({ createdAt: -1 })
    .limit(10)
    .populate('items.productId', 'name images');

  // Get top products
  const topProducts = await Order.aggregate([
    { $unwind: '$items' },
    {
      $group: {
        _id: '$items.productId',
        name: { $first: '$items.name' },
        totalSold: { $sum: '$items.quantity' },
        totalRevenue: { $sum: { $multiply: ['$items.price', '$items.quantity'] } }
      }
    },
    { $sort: { totalSold: -1 } },
    { $limit: 10 }
  ]);

  // Get orders by status
  const ordersByStatus = await Order.aggregate([
    {
      $group: {
        _id: '$orderStatus',
        count: { $sum: 1 }
      }
    }
  ]);

  // Get unique customers count
  const totalCustomers = await Order.distinct('customer.email').then(emails => emails.length);

  // Get sales by month (last 6 months)
  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
  
  const salesByMonth = await Order.aggregate([
    { $match: { createdAt: { $gte: sixMonthsAgo }, paymentStatus: 'completed' } },
    {
      $group: {
        _id: {
          year: { $year: '$createdAt' },
          month: { $month: '$createdAt' }
        },
        orders: { $sum: 1 },
        revenue: { $sum: '$total' }
      }
    },
    { $sort: { '_id.year': 1, '_id.month': 1 } }
  ]);

  res.json({
    success: true,
    data: {
      totalOrders,
      totalRevenue: totalRevenue[0]?.total || 0,
      totalProducts,
      totalCustomers,
      ordersToday,
      revenueToday: revenueToday[0]?.total || 0,
      ordersThisMonth,
      revenueThisMonth: revenueThisMonth[0]?.total || 0,
      recentOrders,
      topProducts,
      ordersByStatus: ordersByStatus.reduce((acc, item) => {
        acc[item._id] = item.count;
        return acc;
      }, {}),
      salesByMonth: salesByMonth.map(item => ({
        month: `${item._id.year}-${String(item._id.month).padStart(2, '0')}`,
        orders: item.orders,
        revenue: item.revenue
      }))
    }
  });
}));

// Get all orders (Admin)
router.get('/orders', authenticateAdmin, asyncHandler(async (req: Request, res: Response) => {
  const {
    search = '',
    status = 'all',
    page = 1,
    limit = 20
  } = req.query;

  const query: any = {};
  
  if (search) {
    query.$or = [
      { orderId: new RegExp(search as string, 'i') },
      { 'customer.email': new RegExp(search as string, 'i') },
      { 'customer.name': new RegExp(search as string, 'i') }
    ];
  }

  if (status !== 'all') {
    query.orderStatus = status;
  }

  const skip = (parseInt(page as string) - 1) * parseInt(limit as string);
  
  const [orders, total] = await Promise.all([
    Order.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit as string))
      .populate('items.productId', 'name images'),
    Order.countDocuments(query)
  ]);

  res.json({
    success: true,
    data: orders,
    pagination: {
      total,
      page: parseInt(page as string),
      totalPages: Math.ceil(total / parseInt(limit as string)),
      hasNextPage: skip + orders.length < total
    }
  });
}));

// Get all products (Admin)
router.get('/products', authenticateAdmin, asyncHandler(async (req: Request, res: Response) => {
  const {
    search = '',
    page = 1,
    limit = 20
  } = req.query;

  const query: any = {};
  
  if (search) {
    query.$or = [
      { name: new RegExp(search as string, 'i') },
      { productId: new RegExp(search as string, 'i') },
      { category: new RegExp(search as string, 'i') }
    ];
  }

  const skip = (parseInt(page as string) - 1) * parseInt(limit as string);
  
  const [products, total] = await Promise.all([
    Product.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit as string)),
    Product.countDocuments(query)
  ]);

  res.json({
    success: true,
    data: products,
    pagination: {
      total,
      page: parseInt(page as string),
      totalPages: Math.ceil(total / parseInt(limit as string)),
      hasNextPage: skip + products.length < total
    }
  });
}));

// Update order status
router.put('/orders/:id/status', authenticateAdmin, asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { status } = req.body;

  const order = await Order.findByIdAndUpdate(
    id,
    { orderStatus: status },
    { new: true, runValidators: true }
  );

  if (!order) {
    throw createError('Order not found', 404);
  }

  logger.info(`Order ${order.orderId} status updated to ${status} by admin ${req.adminId}`);

  res.json({
    success: true,
    message: 'Order status updated successfully',
    data: order
  });
}));

// Create new admin (Super Admin only)
router.post('/create', authenticateAdmin, requireSuperAdmin, validateAdminCreate, asyncHandler(async (req: Request, res: Response) => {
  const { email, password, name, role = 'admin' }: IAdminCreateRequest = req.body;

  const existingAdmin = await Admin.findOne({ email });
  if (existingAdmin) {
    throw createError('Admin with this email already exists', 409);
  }

  const admin = new Admin({
    email,
    password,
    name,
    role
  });

  await admin.save();

  logger.info(`New admin created: ${email} by super admin ${req.adminId}`);

  res.status(201).json({
    success: true,
    message: 'Admin created successfully',
    data: {
      id: admin._id,
      email: admin.email,
      name: admin.name,
      role: admin.role
    }
  });
}));

// Logout (client-side token invalidation)
router.post('/logout', authenticateAdmin, asyncHandler(async (req: Request, res: Response) => {
  logger.info(`Admin logout: ${req.admin?.email}`);
  
  res.json({
    success: true,
    message: 'Logged out successfully'
  });
}));

// Refresh token
router.post('/refresh', asyncHandler(async (req: Request, res: Response) => {
  const { refreshToken } = req.body;

  if (!refreshToken) {
    throw createError('Refresh token required', 401);
  }

  try {
    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET!) as any;
    const admin = await Admin.findById(decoded.adminId);

    if (!admin || !admin.isActive) {
      throw createError('Invalid refresh token', 401);
    }

    const payload: IJWTPayload = {
      adminId: admin._id.toString(),
      email: admin.email,
      role: admin.role
    };

    const newToken = jwt.sign(payload, process.env.JWT_SECRET!, { expiresIn: process.env.JWT_EXPIRES_IN || '24h' });

    res.json({
      success: true,
      data: { token: newToken }
    });
  } catch (error) {
    throw createError('Invalid refresh token', 401);
  }
}));

export default router;