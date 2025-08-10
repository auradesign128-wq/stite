import { Document, Types } from 'mongoose';

export interface IAdmin extends Document {
  _id: Types.ObjectId;
  email: string;
  password: string;
  name: string;
  role: 'admin' | 'super_admin';
  isActive: boolean;
  lastLogin?: Date;
  loginAttempts: number;
  lockUntil?: Date;
  createdAt: Date;
  updatedAt: Date;
  comparePassword(candidatePassword: string): Promise<boolean>;
  isLocked(): boolean;
  incLoginAttempts(): Promise<IAdmin>;
}

export interface IAdminLoginRequest {
  email: string;
  password: string;
}

export interface IAdminCreateRequest {
  email: string;
  password: string;
  name: string;
  role?: 'admin' | 'super_admin';
}

export interface IAdminUpdateRequest {
  name?: string;
  email?: string;
  password?: string;
  role?: 'admin' | 'super_admin';
  isActive?: boolean;
}

export interface IAdminAuthResponse {
  admin: Omit<IAdmin, 'password'>;
  token: string;
  refreshToken: string;
}

export interface IJWTPayload {
  adminId: string;
  email: string;
  role: string;
  iat?: number;
  exp?: number;
}

export interface IRefreshTokenPayload {
  adminId: string;
  tokenVersion: number;
  iat?: number;
  exp?: number;
}

export interface IDashboardStats {
  totalOrders: number;
  totalRevenue: number;
  totalProducts: number;
  totalCustomers: number;
  ordersToday: number;
  revenueToday: number;
  ordersThisMonth: number;
  revenueThisMonth: number;
  recentOrders: any[];
  topProducts: any[];
  ordersByStatus: Record<string, number>;
  salesByMonth: Array<{
    month: string;
    orders: number;
    revenue: number;
  }>;
}