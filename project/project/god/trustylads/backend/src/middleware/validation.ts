import { Request, Response, NextFunction } from 'express';
import { body, param, query, validationResult } from 'express-validator';

export const handleValidationErrors = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array(),
    });
    return;
  }
  next();
};

// Product validation rules
export const validateProduct = [
  body('name')
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('Product name must be between 1 and 200 characters'),
  body('description')
    .trim()
    .isLength({ min: 1, max: 2000 })
    .withMessage('Description must be between 1 and 2000 characters'),
  body('price')
    .isFloat({ min: 0 })
    .withMessage('Price must be a positive number'),
  body('originalPrice')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Original price must be a positive number'),
  body('category')
    .isIn(['shirts', 'watches', 'jewelry'])
    .withMessage('Category must be one of: shirts, watches, jewelry'),
  body('sizes')
    .isArray({ min: 1 })
    .withMessage('At least one size must be provided'),
  body('sizes.*.size')
    .trim()
    .notEmpty()
    .withMessage('Size name is required'),
  body('sizes.*.stock')
    .isInt({ min: 0 })
    .withMessage('Stock must be a non-negative integer'),
  body('images')
    .isArray({ min: 1 })
    .withMessage('At least one image must be provided'),
  body('images.*.url')
    .isURL()
    .withMessage('Image URL must be valid'),
  body('images.*.alt')
    .trim()
    .notEmpty()
    .withMessage('Image alt text is required'),
  handleValidationErrors,
];

// Order validation rules
export const validateOrder = [
  body('customer.email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Valid email is required'),
  body('customer.phone')
    .matches(/^[6-9]\d{9}$/)
    .withMessage('Valid Indian phone number is required'),
  body('items')
    .isArray({ min: 1 })
    .withMessage('At least one item must be provided'),
  body('items.*.productId')
    .isMongoId()
    .withMessage('Valid product ID is required'),
  body('items.*.quantity')
    .isInt({ min: 1 })
    .withMessage('Quantity must be at least 1'),
  body('shipping.firstName')
    .trim()
    .notEmpty()
    .withMessage('First name is required'),
  body('shipping.address')
    .trim()
    .notEmpty()
    .withMessage('Address is required'),
  body('shipping.city')
    .trim()
    .notEmpty()
    .withMessage('City is required'),
  body('shipping.state')
    .trim()
    .notEmpty()
    .withMessage('State is required'),
  body('shipping.pinCode')
    .matches(/^\d{6}$/)
    .withMessage('Valid 6-digit PIN code is required'),
  body('paymentMethod')
    .isIn(['razorpay', 'cod', 'bank_transfer'])
    .withMessage('Invalid payment method'),
  body('total')
    .isFloat({ min: 0 })
    .withMessage('Total must be a positive number'),
  handleValidationErrors,
];

// Admin validation rules
export const validateAdminLogin = [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Valid email is required'),
  body('password')
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters long'),
  handleValidationErrors,
];

export const validateAdminCreate = [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Valid email is required'),
  body('password')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters long'),
  body('name')
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Name must be between 2 and 100 characters'),
  body('role')
    .optional()
    .isIn(['admin', 'super_admin'])
    .withMessage('Role must be admin or super_admin'),
  handleValidationErrors,
];

// Query validation
export const validateProductQuery = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100'),
  query('minPrice')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Min price must be non-negative'),
  query('maxPrice')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Max price must be non-negative'),
  query('category')
    .optional()
    .isIn(['shirts', 'watches', 'jewelry'])
    .withMessage('Invalid category'),
  handleValidationErrors,
];

export const validateObjectId = [
  param('id')
    .isMongoId()
    .withMessage('Invalid ID format'),
  handleValidationErrors,
];