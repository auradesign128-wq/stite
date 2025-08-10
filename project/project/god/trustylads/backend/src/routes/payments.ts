import { Router, Request, Response } from 'express';
import Razorpay from 'razorpay';
import crypto from 'crypto';
import { Order } from '../models/Order';
import { asyncHandler, createError } from '../middleware/errorHandler';
import { paymentLimiter } from '../middleware/rateLimiting';
import { OrderIdGenerator } from '../utils/orderGenerator';
import { logger } from '../utils/logger';

const router = Router();

// Initialize Razorpay
const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID!,
  key_secret: process.env.RAZORPAY_KEY_SECRET!,
});

// Create Razorpay order
router.post('/razorpay/create', paymentLimiter, asyncHandler(async (req: Request, res: Response) => {
  const { amount, orderId, customer } = req.body;

  if (!amount || !orderId || !customer) {
    throw createError('Amount, orderId, and customer details are required', 400);
  }

  const options = {
    amount: Math.round(amount * 100), // Convert to paise
    currency: 'INR',
    receipt: orderId,
    notes: {
      customer_email: customer.email,
      customer_phone: customer.phone,
      customer_name: customer.name || ''
    }
  };

  try {
    const razorpayOrder = await razorpay.orders.create(options);
    
    logger.info(`Razorpay order created: ${razorpayOrder.id} for ${orderId}`);

    res.json({
      success: true,
      data: {
        order: {
          id: razorpayOrder.id,
          amount: razorpayOrder.amount,
          currency: razorpayOrder.currency,
          receipt: razorpayOrder.receipt,
          status: razorpayOrder.status
        },
        key: process.env.RAZORPAY_KEY_ID
      }
    });
  } catch (error: any) {
    logger.error('Razorpay order creation failed:', error);
    throw createError('Failed to create payment order', 500);
  }
}));

// Verify Razorpay payment
router.post('/razorpay/verify', paymentLimiter, asyncHandler(async (req: Request, res: Response) => {
  const {
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
    orderId
  } = req.body;

  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !orderId) {
    throw createError('Missing required payment verification parameters', 400);
  }

  // Verify signature
  const body = razorpay_order_id + '|' + razorpay_payment_id;
  const expectedSignature = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET!)
    .update(body.toString())
    .digest('hex');

  if (expectedSignature !== razorpay_signature) {
    logger.error(`Payment signature verification failed for order ${orderId}`);
    throw createError('Payment verification failed', 400);
  }

  try {
    // Fetch payment details from Razorpay
    const payment = await razorpay.payments.fetch(razorpay_payment_id);
    
    if (payment.status !== 'captured') {
      throw createError('Payment not captured', 400);
    }

    // Update order with payment details
    const order = await Order.findOneAndUpdate(
      { orderId },
      {
        paymentStatus: 'completed',
        orderStatus: 'processing',
        razorpayOrderId: razorpay_order_id,
        razorpayPaymentId: razorpay_payment_id,
        razorpaySignature: razorpay_signature
      },
      { new: true }
    );

    if (!order) {
      throw createError('Order not found', 404);
    }

    logger.info(`Payment verified successfully for order ${orderId}`);

    res.json({
      success: true,
      message: 'Payment verified successfully',
      data: {
        orderId: order.orderId,
        paymentStatus: order.paymentStatus,
        orderStatus: order.orderStatus,
        paymentId: razorpay_payment_id
      }
    });
  } catch (error: any) {
    logger.error('Payment verification error:', error);
    
    // Update order status to failed
    await Order.findOneAndUpdate(
      { orderId },
      { paymentStatus: 'failed' }
    );

    throw createError('Payment verification failed', 500);
  }
}));

// Handle payment failure
router.post('/razorpay/failure', asyncHandler(async (req: Request, res: Response) => {
  const { orderId, error } = req.body;

  if (!orderId) {
    throw createError('Order ID is required', 400);
  }

  // Update order status to failed
  const order = await Order.findOneAndUpdate(
    { orderId },
    { 
      paymentStatus: 'failed',
      notes: error?.description || 'Payment failed'
    },
    { new: true }
  );

  if (!order) {
    throw createError('Order not found', 404);
  }

  logger.warn(`Payment failed for order ${orderId}: ${error?.description || 'Unknown error'}`);

  res.json({
    success: true,
    message: 'Payment failure recorded',
    data: {
      orderId: order.orderId,
      paymentStatus: order.paymentStatus
    }
  });
}));

// Get payment status
router.get('/status/:orderId', asyncHandler(async (req: Request, res: Response) => {
  const { orderId } = req.params;

  const order = await Order.findOne({ orderId }, 'paymentStatus razorpayPaymentId razorpayOrderId total');
  
  if (!order) {
    throw createError('Order not found', 404);
  }

  let paymentDetails = null;
  
  // If payment was made via Razorpay, fetch additional details
  if (order.razorpayPaymentId) {
    try {
      const payment = await razorpay.payments.fetch(order.razorpayPaymentId);
      paymentDetails = {
        method: payment.method,
        bank: payment.bank,
        wallet: payment.wallet,
        vpa: payment.vpa,
        card_id: payment.card_id,
        amount: payment.amount / 100, // Convert from paise
        status: payment.status,
        created_at: payment.created_at
      };
    } catch (error) {
      logger.error('Failed to fetch payment details from Razorpay:', error);
    }
  }

  res.json({
    success: true,
    data: {
      orderId: order.orderId,
      paymentStatus: order.paymentStatus,
      total: order.total,
      paymentDetails
    }
  });
}));

// Refund payment (Admin only)
router.post('/razorpay/refund', asyncHandler(async (req: Request, res: Response) => {
  const { orderId, amount, reason } = req.body;

  if (!orderId) {
    throw createError('Order ID is required', 400);
  }

  const order = await Order.findOne({ orderId });
  if (!order) {
    throw createError('Order not found', 404);
  }

  if (!order.razorpayPaymentId) {
    throw createError('No payment found for this order', 400);
  }

  if (order.paymentStatus !== 'completed') {
    throw createError('Cannot refund incomplete payment', 400);
  }

  try {
    const refundAmount = amount ? Math.round(amount * 100) : Math.round(order.total * 100);
    
    const refund = await razorpay.payments.refund(order.razorpayPaymentId, {
      amount: refundAmount,
      notes: {
        reason: reason || 'Order refund',
        order_id: orderId
      }
    });

    // Update order status
    await Order.findOneAndUpdate(
      { orderId },
      { 
        paymentStatus: 'refunded',
        orderStatus: 'cancelled',
        cancelReason: reason || 'Refunded',
        notes: `Refund ID: ${refund.id}`
      }
    );

    logger.info(`Refund processed for order ${orderId}: ${refund.id}`);

    res.json({
      success: true,
      message: 'Refund processed successfully',
      data: {
        refundId: refund.id,
        amount: refund.amount / 100,
        status: refund.status
      }
    });
  } catch (error: any) {
    logger.error('Refund processing failed:', error);
    throw createError('Failed to process refund', 500);
  }
}));

// Webhook endpoint for Razorpay events
router.post('/razorpay/webhook', asyncHandler(async (req: Request, res: Response) => {
  const webhookSignature = req.headers['x-razorpay-signature'] as string;
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

  if (!webhookSecret) {
    logger.warn('Razorpay webhook secret not configured');
    return res.status(200).json({ success: true });
  }

  // Verify webhook signature
  const expectedSignature = crypto
    .createHmac('sha256', webhookSecret)
    .update(JSON.stringify(req.body))
    .digest('hex');

  if (webhookSignature !== expectedSignature) {
    logger.error('Invalid webhook signature');
    return res.status(400).json({ error: 'Invalid signature' });
  }

  const { event, payload } = req.body;

  try {
    switch (event) {
      case 'payment.captured':
        await handlePaymentCaptured(payload.payment.entity);
        break;
      case 'payment.failed':
        await handlePaymentFailed(payload.payment.entity);
        break;
      case 'refund.processed':
        await handleRefundProcessed(payload.refund.entity);
        break;
      default:
        logger.info(`Unhandled webhook event: ${event}`);
    }

    res.status(200).json({ success: true });
  } catch (error) {
    logger.error('Webhook processing error:', error);
    res.status(500).json({ error: 'Webhook processing failed' });
  }
}));

// Helper functions for webhook handlers
async function handlePaymentCaptured(payment: any) {
  const orderId = payment.notes?.order_id || payment.description;
  if (!orderId) return;

  await Order.findOneAndUpdate(
    { orderId },
    {
      paymentStatus: 'completed',
      orderStatus: 'processing',
      razorpayPaymentId: payment.id
    }
  );

  logger.info(`Payment captured via webhook: ${payment.id} for order ${orderId}`);
}

async function handlePaymentFailed(payment: any) {
  const orderId = payment.notes?.order_id || payment.description;
  if (!orderId) return;

  await Order.findOneAndUpdate(
    { orderId },
    {
      paymentStatus: 'failed',
      notes: payment.error_description || 'Payment failed'
    }
  );

  logger.info(`Payment failed via webhook: ${payment.id} for order ${orderId}`);
}

async function handleRefundProcessed(refund: any) {
  const paymentId = refund.payment_id;
  
  const order = await Order.findOne({ razorpayPaymentId: paymentId });
  if (!order) return;

  await Order.findOneAndUpdate(
    { _id: order._id },
    {
      paymentStatus: 'refunded',
      notes: `${order.notes || ''} | Refund processed: ${refund.id}`
    }
  );

  logger.info(`Refund processed via webhook: ${refund.id} for order ${order.orderId}`);
}

export default router;