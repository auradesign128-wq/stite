import { Document, Types } from 'mongoose';

export interface IProductSize {
  size: string;
  stock: number;
}

export interface IProductImage {
  url: string;
  alt: string;
  isPrimary: boolean;
}

export interface IProductSpecification {
  key: string;
  value: string;
}

export interface IProduct extends Document {
  _id: Types.ObjectId;
  productId: string;
  name: string;
  description: string;
  price: number;
  originalPrice?: number;
  category: 'shirts' | 'watches' | 'jewelry';
  sizes: IProductSize[];
  totalStock: number;
  images: IProductImage[];
  specifications: IProductSpecification[];
  tags: string[];
  featured: boolean;
  isActive: boolean;
  rating: number;
  reviewCount: number;
  salesCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface IProductCreateRequest {
  name: string;
  description: string;
  price: number;
  originalPrice?: number;
  category: 'shirts' | 'watches' | 'jewelry';
  sizes: IProductSize[];
  images: IProductImage[];
  specifications?: IProductSpecification[];
  tags?: string[];
  featured?: boolean;
}

export interface IProductUpdateRequest extends Partial<IProductCreateRequest> {
  isActive?: boolean;
}

export interface IProductQuery {
  category?: string;
  search?: string;
  minPrice?: number;
  maxPrice?: number;
  featured?: boolean;
  inStock?: boolean;
  sortBy?: 'price-asc' | 'price-desc' | 'name-asc' | 'rating' | 'newest' | 'popular';
  page?: number;
  limit?: number;
}

export interface IProductResponse {
  products: IProduct[];
  total: number;
  page: number;
  totalPages: number;
  hasNextPage: boolean;
}