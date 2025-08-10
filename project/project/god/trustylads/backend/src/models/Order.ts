import mongoose, { Schema } from 'mongoose';
import { IOrder, OrderStatus, PaymentStatus, PaymentMethod } from '../types/order';
import { OrderIdGenerator } from '../utils/orderGenerator';

const OrderItemSchema = new Schema({
  productId: {
    type: Schema.Types.ObjectId,
    ref: 'Product',
    required: true,
  },
  name: {
    type: String,
    required: true,
    trim: true,
  },
  price: {
    type: Number,
    required: true,
    min: 0,
  },
  size: {
    type: String,
    required: true,
    trim: true,
  },
  quantity: {
    type: Number,
    required: true,
    min: 1,
  },
  image: {
    type: String,
    trim: true,
  },
}, { _id: false });

const CustomerSchema = new Schema({
  name: {
    type: String,
    trim: true,
  },
  email: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
    index: true,
  },
  phone: {
    type: String,
    required: true,
    trim: true,
  },
}, { _id: false });

const ShippingAddressSchema = new Schema({
  firstName: {
    type: String,
    required: true,
    trim: true,
  },
  lastName: {
    type: String,
    trim: true,
  },
  company: {
    type: String,
    trim: true,
  },
  address: {
    type: String,
    required: true,
    trim: true,
  },
  apartment: {
    type: String,
    trim: true,
  },
  city: {
    type: String,
    required: true,
    trim: true,
  },
  state: {
    type: String,
    required: true,
    trim: true,
  },
  pinCode: {
    type: String,
    required: true,
    trim: true,
    match: /^\d{6}$/,
  },
  country: {
    type: String,
    required: true,
    trim: true,
    default: 'India',
  },
}, { _id: false });

const StatusHistorySchema = new Schema({
  status: {
    type: String,
    required: true,
    enum: ['pending', 'processing', 'shipped', 'delivered', 'cancelled'],
  },
  timestamp: {
    type: Date,
    required: true,
    default: Date.now,
  },
  note: {
    type: String,
    trim: true,
  },
}, { _id: false });

const OrderSchema = new Schema<IOrder>({
  orderId: {
    type: String,
    required: true,
    unique: true,
    index: true,
  },
  customer: {
    type: CustomerSchema,
    required: true,
  },
  items: {
    type: [OrderItemSchema],
    required: true,
    validate: {
      validator: function(items: any[]) {
        return items && items.length > 0;
      },
      message: 'Order must contain at least one item',
    },
  },
  shipping: {
    type: ShippingAddressSchema,
    required: true,
  },
  subtotal: {
    type: Number,
    required: true,
    min: 0,
  },
  shippingCost: {
    type: Number,
    required: true,
    min: 0,
    default: 0,
  },
  tax: {
    type: Number,
    required: true,
    min: 0,
    default: 0,
  },
  total: {
    type: Number,
    required: true,
    min: 0,
    index: true,
  },
  orderStatus: {
    type: String,
    required: true,
    enum: ['pending', 'processing', 'shipped', 'delivered', 'cancelled'],
    default: 'pending',
    index: true,
  },
  paymentStatus: {
    type: String,
    required: true,
    enum: ['pending', 'completed', 'failed', 'refunded'],
    default: 'pending',
    index: true,
  },
  paymentMethod: {
    type: String,
    required: true,
    enum: ['razorpay', 'cod', 'bank_transfer'],
    index: true,
  },
  razorpayOrderId: {
    type: String,
    trim: true,
    index: true,
  },
  razorpayPaymentId: {
    type: String,
    trim: true,
    index: true,
  },
  razorpaySignature: {
    type: String,
    trim: true,
  },
  trackingId: {
    type: String,
    trim: true,
    index: true,
  },
  statusHistory: {
    type: [StatusHistorySchema],
    default: [],
  },
  estimatedDelivery: {
    type: Date,
    index: true,
  },
  deliveredAt: {
    type: Date,
  },
  cancelledAt: {
    type: Date,
  },
  cancelReason: {
    type: String,
    trim: true,
  },
  notes: {
    type: String,
    trim: true,
  },
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true },
});

// Indexes for better query performance
OrderSchema.index({ 'customer.email': 1, createdAt: -1 });
OrderSchema.index({ orderStatus: 1, createdAt: -1 });
OrderSchema.index({ paymentStatus: 1, paymentMethod: 1 });
OrderSchema.index({ createdAt: -1 });
OrderSchema.index({ total: -1 });

// Pre-save middleware to generate orderId and add status history
OrderSchema.pre('save', function(next) {
  // Generate orderId if not provided
  if (!this.orderId) {
    this.orderId = OrderIdGenerator.generateOrderId();
  }
  
  // Add initial status to history if this is a new order
  if (this.isNew) {
    this.statusHistory.push({
      status: this.orderStatus,
      timestamp: new Date(),
      note: 'Order created',
    });
  }
  
  // Add status change to history if status was modified
  if (this.isModified('orderStatus') && !this.isNew) {
    this.statusHistory.push({
      status: this.orderStatus,
      timestamp: new Date(),
      note: `Order status changed to ${this.orderStatus}`,
    });
    
    // Set delivery date if status is delivered
    if (this.orderStatus === 'delivered' && !this.deliveredAt) {
      this.deliveredAt = new Date();
    }
    
    // Set cancellation date if status is cancelled
    if (this.orderStatus === 'cancelled' && !this.cancelledAt) {
      this.cancelledAt = new Date();
    }
  }
  
  next();
});

// Virtual for order age in days
OrderSchema.virtual('ageInDays').get(function(this: IOrder) {
  const now = new Date();
  const created = new Date(this.createdAt);
  const diffTime = Math.abs(now.getTime() - created.getTime());
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
});

// Virtual for total items count
OrderSchema.virtual('totalItems').get(function(this: IOrder) {
  return this.items.reduce((total, item) => total + item.quantity, 0);
});

// Virtual for short order reference
OrderSchema.virtual('shortReference').get(function(this: IOrder) {
  return OrderIdGenerator.generateShortReference(this.orderId);
});

// Static method to find orders with filters
OrderSchema.statics.findWithFilters = function(filters: any = {}) {
  const query: any = {};
  
  if (filters.orderId) {
    query.orderId = new RegExp(filters.orderId, 'i');
  }
  
  if (filters.customerEmail) {
    query['customer.email'] = new RegExp(filters.customerEmail, 'i');
  }
  
  if (filters.orderStatus) {
    query.orderStatus = filters.orderStatus;
  }
  
  if (filters.paymentStatus) {
    query.paymentStatus = filters.paymentStatus;
  }
  
  if (filters.paymentMethod) {
    query.paymentMethod = filters.paymentMethod;
  }
  
  if (filters.startDate || filters.endDate) {
    query.createdAt = {};
    if (filters.startDate) query.createdAt.$gte = new Date(filters.startDate);
    if (filters.endDate) query.createdAt.$lte = new Date(filters.endDate);
  }
  
  if (filters.search) {
    query.$or = [
      { orderId: new RegExp(filters.search, 'i') },
      { 'customer.email': new RegExp(filters.search, 'i') },
      { 'customer.name': new RegExp(filters.search, 'i') },
      { 'customer.phone': new RegExp(filters.search, 'i') },
    ];
  }
  
  let sortQuery: any = {};
  switch (filters.sortBy) {
    case 'oldest':
      sortQuery = { createdAt: 1 };
      break;
    case 'total-asc':
      sortQuery = { total: 1 };
      break;
    case 'total-desc':
      sortQuery = { total: -1 };
      break;
    default:
      sortQuery = { createdAt: -1 };
  }
  
  return this.find(query).sort(sortQuery);
};

// Static method to get order statistics
OrderSchema.statics.getStats = async function(filters: any = {}) {
  const matchStage: any = {};
  
  if (filters.startDate || filters.endDate) {
    matchStage.createdAt = {};
    if (filters.startDate) matchStage.createdAt.$gte = new Date(filters.startDate);
    if (filters.endDate) matchStage.createdAt.$lte = new Date(filters.endDate);
  }
  
  const pipeline = [
    { $match: matchStage },
    {
      $group: {
        _id: null,
        totalOrders: { $sum: 1 },
        totalRevenue: { $sum: '$total' },
        averageOrderValue: { $avg: '$total' },
        ordersByStatus: {
          $push: '$orderStatus'
        },
        ordersByPaymentMethod: {
          $push: '$paymentMethod'
        },
      }
    },
    {
      $project: {
        _id: 0,
        totalOrders: 1,
        totalRevenue: 1,
        averageOrderValue: { $round: ['$averageOrderValue', 2] },
        ordersByStatus: 1,
        ordersByPaymentMethod: 1,
      }
    }
  ];
  
  const result = await this.aggregate(pipeline);
  return result[0] || {
    totalOrders: 0,
    totalRevenue: 0,
    averageOrderValue: 0,
    ordersByStatus: [],
    ordersByPaymentMethod: [],
  };
};

export const Order = mongoose.model<IOrder>('Order', OrderSchema);
export default Order;