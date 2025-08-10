import mongoose, { Schema } from 'mongoose';
import { IProduct } from '../types/product';

const ProductSizeSchema = new Schema({
  size: {
    type: String,
    required: true,
    trim: true,
  },
  stock: {
    type: Number,
    required: true,
    min: 0,
    default: 0,
  },
}, { _id: false });

const ProductImageSchema = new Schema({
  url: {
    type: String,
    required: true,
    trim: true,
  },
  alt: {
    type: String,
    required: true,
    trim: true,
  },
  isPrimary: {
    type: Boolean,
    default: false,
  },
}, { _id: false });

const ProductSpecificationSchema = new Schema({
  key: {
    type: String,
    required: true,
    trim: true,
  },
  value: {
    type: String,
    required: true,
    trim: true,
  },
}, { _id: false });

const ProductSchema = new Schema<IProduct>({
  productId: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    index: true,
  },
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 200,
    index: true,
  },
  description: {
    type: String,
    required: true,
    trim: true,
    maxlength: 2000,
  },
  price: {
    type: Number,
    required: true,
    min: 0,
    index: true,
  },
  originalPrice: {
    type: Number,
    min: 0,
    validate: {
      validator: function(this: IProduct, value: number) {
        return !value || value >= this.price;
      },
      message: 'Original price must be greater than or equal to current price',
    },
  },
  category: {
    type: String,
    required: true,
    enum: ['shirts', 'watches', 'jewelry'],
    lowercase: true,
    index: true,
  },
  sizes: {
    type: [ProductSizeSchema],
    required: true,
    validate: {
      validator: function(sizes: any[]) {
        return sizes && sizes.length > 0;
      },
      message: 'At least one size must be provided',
    },
  },
  totalStock: {
    type: Number,
    default: 0,
    min: 0,
    index: true,
  },
  images: {
    type: [ProductImageSchema],
    required: true,
    validate: {
      validator: function(images: any[]) {
        return images && images.length > 0;
      },
      message: 'At least one image must be provided',
    },
  },
  specifications: {
    type: [ProductSpecificationSchema],
    default: [],
  },
  tags: {
    type: [String],
    default: [],
    index: true,
  },
  featured: {
    type: Boolean,
    default: false,
    index: true,
  },
  isActive: {
    type: Boolean,
    default: true,
    index: true,
  },
  rating: {
    type: Number,
    default: 0,
    min: 0,
    max: 5,
  },
  reviewCount: {
    type: Number,
    default: 0,
    min: 0,
  },
  salesCount: {
    type: Number,
    default: 0,
    min: 0,
    index: true,
  },
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true },
});

// Indexes for better query performance
ProductSchema.index({ name: 'text', description: 'text', tags: 'text' });
ProductSchema.index({ category: 1, price: 1 });
ProductSchema.index({ featured: 1, isActive: 1 });
ProductSchema.index({ createdAt: -1 });
ProductSchema.index({ salesCount: -1 });

// Pre-save middleware to calculate total stock
ProductSchema.pre('save', function(next) {
  if (this.isModified('sizes')) {
    this.totalStock = this.sizes.reduce((total, size) => total + size.stock, 0);
  }
  next();
});

// Pre-save middleware to generate productId if not provided
ProductSchema.pre('save', function(next) {
  if (!this.productId) {
    const prefix = this.category.toUpperCase().substring(0, 3);
    const timestamp = Date.now().toString().slice(-6);
    const random = Math.random().toString(36).substring(2, 5).toUpperCase();
    this.productId = `TL_${prefix}_${timestamp}${random}`;
  }
  next();
});

// Virtual for discount percentage
ProductSchema.virtual('discountPercentage').get(function(this: IProduct) {
  if (this.originalPrice && this.originalPrice > this.price) {
    return Math.round(((this.originalPrice - this.price) / this.originalPrice) * 100);
  }
  return 0;
});

// Virtual for availability status
ProductSchema.virtual('isInStock').get(function(this: IProduct) {
  return this.totalStock > 0;
});

// Static method to find products with filters
ProductSchema.statics.findWithFilters = function(filters: any = {}) {
  const query: any = { isActive: true };
  
  if (filters.category) {
    query.category = filters.category;
  }
  
  if (filters.search) {
    query.$text = { $search: filters.search };
  }
  
  if (filters.minPrice || filters.maxPrice) {
    query.price = {};
    if (filters.minPrice) query.price.$gte = filters.minPrice;
    if (filters.maxPrice) query.price.$lte = filters.maxPrice;
  }
  
  if (filters.featured !== undefined) {
    query.featured = filters.featured;
  }
  
  if (filters.inStock) {
    query.totalStock = { $gt: 0 };
  }
  
  let sortQuery: any = {};
  switch (filters.sortBy) {
    case 'price-asc':
      sortQuery = { price: 1 };
      break;
    case 'price-desc':
      sortQuery = { price: -1 };
      break;
    case 'name-asc':
      sortQuery = { name: 1 };
      break;
    case 'rating':
      sortQuery = { rating: -1, reviewCount: -1 };
      break;
    case 'newest':
      sortQuery = { createdAt: -1 };
      break;
    case 'popular':
      sortQuery = { salesCount: -1 };
      break;
    default:
      sortQuery = { featured: -1, createdAt: -1 };
  }
  
  return this.find(query).sort(sortQuery);
};

export const Product = mongoose.model<IProduct>('Product', ProductSchema);
export default Product;