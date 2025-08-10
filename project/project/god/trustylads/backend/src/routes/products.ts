import { Router, Request, Response } from 'express';
import { Product } from '../models/Product';
import { IProductCreateRequest, IProductUpdateRequest, IProductQuery } from '../types/product';
import { authenticateAdmin, optionalAuth } from '../middleware/auth';
import { validateProduct, validateProductQuery, validateObjectId } from '../middleware/validation';
import { asyncHandler, createError } from '../middleware/errorHandler';
import { logger } from '../utils/logger';

const router = Router();

// Get all products with filtering, sorting, and pagination
router.get('/', validateProductQuery, asyncHandler(async (req: Request, res: Response) => {
  const {
    category,
    search,
    minPrice,
    maxPrice,
    featured,
    inStock,
    sortBy = 'newest',
    page = 1,
    limit = 12
  } = req.query as any;

  const filters: IProductQuery = {
    category,
    search,
    minPrice: minPrice ? parseFloat(minPrice) : undefined,
    maxPrice: maxPrice ? parseFloat(maxPrice) : undefined,
    featured: featured === 'true',
    inStock: inStock === 'true',
    sortBy,
    page: parseInt(page),
    limit: parseInt(limit)
  };

  const query = Product.findWithFilters(filters);
  
  const skip = (filters.page! - 1) * filters.limit!;
  const products = await query.skip(skip).limit(filters.limit!);
  const total = await Product.countDocuments(query.getQuery());
  
  const totalPages = Math.ceil(total / filters.limit!);
  const hasNextPage = filters.page! < totalPages;

  res.json({
    success: true,
    data: {
      products,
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

// Get featured products
router.get('/featured', asyncHandler(async (req: Request, res: Response) => {
  const limit = parseInt(req.query.limit as string) || 8;
  
  const products = await Product.find({ 
    featured: true, 
    isActive: true,
    totalStock: { $gt: 0 }
  })
  .sort({ salesCount: -1, createdAt: -1 })
  .limit(limit);

  res.json({
    success: true,
    data: products
  });
}));

// Get product categories
router.get('/categories', asyncHandler(async (req: Request, res: Response) => {
  const categories = await Product.distinct('category', { isActive: true });
  
  res.json({
    success: true,
    data: categories
  });
}));

// Search products
router.get('/search', asyncHandler(async (req: Request, res: Response) => {
  const { q, limit = 10 } = req.query;
  
  if (!q || typeof q !== 'string' || q.length < 2) {
    throw createError('Search query must be at least 2 characters long', 400);
  }

  const products = await Product.find({
    $text: { $search: q },
    isActive: true
  })
  .sort({ score: { $meta: 'textScore' }, salesCount: -1 })
  .limit(parseInt(limit as string));

  res.json({
    success: true,
    data: products
  });
}));

// Get related products
router.get('/related/:id', validateObjectId, asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { category, limit = 4 } = req.query;
  
  const product = await Product.findById(id);
  if (!product) {
    throw createError('Product not found', 404);
  }

  const relatedProducts = await Product.find({
    _id: { $ne: id },
    category: category || product.category,
    isActive: true
  })
  .sort({ salesCount: -1, rating: -1 })
  .limit(parseInt(limit as string));

  res.json({
    success: true,
    data: relatedProducts
  });
}));

// Get single product by ID
router.get('/:id', validateObjectId, asyncHandler(async (req: Request, res: Response) => {
  const product = await Product.findOne({ 
    _id: req.params.id, 
    isActive: true 
  });
  
  if (!product) {
    throw createError('Product not found', 404);
  }

  res.json({
    success: true,
    data: product
  });
}));

// Create new product (Admin only)
router.post('/', authenticateAdmin, validateProduct, asyncHandler(async (req: Request, res: Response) => {
  const productData: IProductCreateRequest = req.body;
  
  // Ensure at least one image is marked as primary
  if (!productData.images.some(img => img.isPrimary)) {
    productData.images[0].isPrimary = true;
  }

  const product = new Product(productData);
  await product.save();

  logger.info(`Product created: ${product.name} by admin ${req.adminId}`);

  res.status(201).json({
    success: true,
    message: 'Product created successfully',
    data: product
  });
}));

// Update product (Admin only)
router.put('/:id', authenticateAdmin, validateObjectId, validateProduct, asyncHandler(async (req: Request, res: Response) => {
  const updateData: IProductUpdateRequest = req.body;
  
  const product = await Product.findByIdAndUpdate(
    req.params.id,
    updateData,
    { new: true, runValidators: true }
  );

  if (!product) {
    throw createError('Product not found', 404);
  }

  logger.info(`Product updated: ${product.name} by admin ${req.adminId}`);

  res.json({
    success: true,
    message: 'Product updated successfully',
    data: product
  });
}));

// Update product stock (Admin only)
router.patch('/:id/stock', authenticateAdmin, validateObjectId, asyncHandler(async (req: Request, res: Response) => {
  const { sizes } = req.body;
  
  if (!Array.isArray(sizes)) {
    throw createError('Sizes array is required', 400);
  }

  const product = await Product.findById(req.params.id);
  if (!product) {
    throw createError('Product not found', 404);
  }

  // Update stock for each size
  sizes.forEach((sizeUpdate: any) => {
    const sizeIndex = product.sizes.findIndex(s => s.size === sizeUpdate.size);
    if (sizeIndex !== -1) {
      product.sizes[sizeIndex].stock = sizeUpdate.stock;
    }
  });

  await product.save();

  logger.info(`Product stock updated: ${product.name} by admin ${req.adminId}`);

  res.json({
    success: true,
    message: 'Product stock updated successfully',
    data: product
  });
}));

// Toggle product active status (Admin only)
router.patch('/:id/toggle-status', authenticateAdmin, validateObjectId, asyncHandler(async (req: Request, res: Response) => {
  const product = await Product.findById(req.params.id);
  
  if (!product) {
    throw createError('Product not found', 404);
  }

  product.isActive = !product.isActive;
  await product.save();

  logger.info(`Product status toggled: ${product.name} (${product.isActive ? 'activated' : 'deactivated'}) by admin ${req.adminId}`);

  res.json({
    success: true,
    message: `Product ${product.isActive ? 'activated' : 'deactivated'} successfully`,
    data: product
  });
}));

// Delete product (Admin only)
router.delete('/:id', authenticateAdmin, validateObjectId, asyncHandler(async (req: Request, res: Response) => {
  const product = await Product.findByIdAndDelete(req.params.id);
  
  if (!product) {
    throw createError('Product not found', 404);
  }

  logger.info(`Product deleted: ${product.name} by admin ${req.adminId}`);

  res.json({
    success: true,
    message: 'Product deleted successfully'
  });
}));

export default router;