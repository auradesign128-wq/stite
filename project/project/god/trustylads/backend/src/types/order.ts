import { Document, Types } from 'mongoose';

export interface IOrderItem {
  productId: Types.ObjectId;
  name: string;
  price: number;
  size: string;
  quantity: number;
  image?: string;
}

export interface ICustomer {
  name?: string;
  email: string;
  phone: string;
}

export interface IShippingAddress {
  firstName: string;
  lastName: string;
  company?: string;
  address: string;
  apartment?: string;
  city: string;
  state: string;
  pinCode: string;
  country: string;
}

export interface IStatusHistory {
  status: OrderStatus;
  timestamp: Date;
  note?: string;
}

export type OrderStatus = 'pending' | 'processing' | 'shipped' | 'delivered' | 'cancelled';
export type PaymentStatus = 'pending' | 'completed' | 'failed' | 'refunded';
export type PaymentMethod = 'razorpay' | 'cod' | 'bank_transfer';

export interface IOrder extends Document {
  _id: Types.ObjectId;
  orderId: string;
  customer: ICustomer;
  items: IOrderItem[];
  shipping: IShippingAddress;
  subtotal: number;
  shippingCost: number;
  tax: number;
  total: number;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
  trackingId?: string;
  statusHistory: IStatusHistory[];
  estimatedDelivery?: Date;
  deliveredAt?: Date;
  cancelledAt?: Date;
  cancelReason?: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IOrderCreateRequest {
  customer: ICustomer;
  items: Omit<IOrderItem, 'productId'>[];
  shipping: IShippingAddress;
  paymentMethod: PaymentMethod;
  subtotal: number;
  shippingCost: number;
  tax: number;
  total: number;
  notes?: string;
}

export interface IOrderUpdateRequest {
  orderStatus?: OrderStatus;
  paymentStatus?: PaymentStatus;
  trackingId?: string;
  estimatedDelivery?: Date;
  notes?: string;
}

export interface IOrderQuery {
  orderId?: string;
  customerEmail?: string;
  orderStatus?: OrderStatus;
  paymentStatus?: PaymentStatus;
  paymentMethod?: PaymentMethod;
  startDate?: Date;
  endDate?: Date;
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: 'newest' | 'oldest' | 'total-asc' | 'total-desc';
}

export interface IOrderResponse {
  orders: IOrder[];
  total: number;
  page: number;
  totalPages: number;
  hasNextPage: boolean;
}

export interface IOrderStats {
  totalOrders: number;
  totalRevenue: number;
  averageOrderValue: number;
  ordersByStatus: Record<OrderStatus, number>;
  ordersByPaymentMethod: Record<PaymentMethod, number>;
  recentOrders: IOrder[];
  topProducts: Array<{
    productId: string;
    name: string;
    totalQuantity: number;
    totalRevenue: number;
  }>;
}