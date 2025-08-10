import Razorpay from 'razorpay';
import crypto from 'crypto';
import { Order } from '../models/Order';
import { OrderIdGenerator } from '../utils/orderGenerator';
import { logger } from '../utils/logger';

interface PaymentOrderData {
  amount: number;
  currency?: string;
  receipt: string;
  notes?: Record<string, string>;
}

interface PaymentVerificationData {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RefundData {
  paymentId: string;
  amount?: number;
  reason?: string;
  notes?: Record<string, string>;
}

class PaymentService {
  private razorpay: Razorpay | null = null;
  private isConfigured: boolean;

  constructor() {
    this.isConfigured = !!(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
    
    if (this.isConfigured) {
      this.razorpay = new Razorpay({
        key_id: process.env.RAZORPAY_KEY_ID!,
        key_secret: process.env.RAZORPAY_KEY_SECRET!,
      });
      logger.info('Razorpay payment service initialized');
    } else {
      logger.warn('Razorpay not configured - payment service unavailable');
    }
  }

  /**
   * Create a payment order
   */
  async createPaymentOrder(data: PaymentOrderData): Promise<any> {
    if (!this.razorpay) {
      throw new Error('Payment service not configured');
    }

    try {
      const options = {
        amount: Math.round(data.amount * 100), // Convert to paise
        currency: data.currency || 'INR',
        receipt: data.receipt,
        notes: data.notes || {},
      };

      const order = await this.razorpay.orders.create(options);
      
      logger.info(`Payment order created: ${order.id} for receipt ${data.receipt}`);
      
      return {
        id: order.id,
        amount: order.amount,
        currency: order.currency,
        receipt: order.receipt,
        status: order.status,
        created_at: order.created_at,
      };
    } catch (error: any) {
      logger.error('Failed to create payment order:', error);
      throw new Error(`Payment order creation failed: ${error.message}`);
    }
  }

  /**
   * Verify payment signature
   */
  verifyPaymentSignature(data: PaymentVerificationData): boolean {
    if (!process.env.RAZORPAY_KEY_SECRET) {
      throw new Error('Razorpay key secret not configured');
    }

    const body = data.razorpay_order_id + '|' + data.razorpay_payment_id;
    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(body.toString())
      .digest('hex');

    return expectedSignature === data.razorpay_signature;
  }

  /**
   * Fetch payment details
   */
  async getPaymentDetails(paymentId: string): Promise<any> {
    if (!this.razorpay) {
      throw new Error('Payment service not configured');
    }

    try {
      const payment = await this.razorpay.payments.fetch(paymentId);
      
      return {
        id: payment.id,
        amount: payment.amount / 100, // Convert from paise
        currency: payment.currency,
        status: payment.status,
        method: payment.method,
        bank: payment.bank,
        wallet: payment.wallet,
        vpa: payment.vpa,
        card_id: payment.card_id,
        order_id: payment.order_id,
        created_at: payment.created_at,
        captured: payment.captured,
        description: payment.description,
        email: payment.email,
        contact: payment.contact,
      };
    } catch (error: any) {
      logger.error('Failed to fetch payment details:', error);
      throw new Error(`Failed to fetch payment: ${error.message}`);
    }
  }

  /**
   * Capture payment (for authorized payments)
   */
  async capturePayment(paymentId: string, amount?: number): Promise<any> {
    if (!this.razorpay) {
      throw new Error('Payment service not configured');
    }

    try {
      const captureData: any = {};
      if (amount) {
        captureData.amount = Math.round(amount * 100); // Convert to paise
      }

      const payment = await this.razorpay.payments.capture(paymentId, captureData.amount || 0);
      
      logger.info(`Payment captured: ${paymentId}`);
      
      return {
        id: payment.id,
        amount: payment.amount / 100,
        status: payment.status,
        captured: payment.captured,
      };
    } catch (error: any) {
      logger.error('Failed to capture payment:', error);
      throw new Error(`Payment capture failed: ${error.message}`);
    }
  }

  /**
   * Create refund
   */
  async createRefund(data: RefundData): Promise<any> {
    if (!this.razorpay) {
      throw new Error('Payment service not configured');
    }

    try {
      const refundOptions: any = {
        notes: data.notes || {},
      };

      if (data.amount) {
        refundOptions.amount = Math.round(data.amount * 100); // Convert to paise
      }

      if (data.reason) {
        refundOptions.notes.reason = data.reason;
      }

      const refund = await this.razorpay.payments.refund(data.paymentId, refundOptions);
      
      logger.info(`Refund created: ${refund.id} for payment ${data.paymentId}`);
      
      return {
        id: refund.id,
        payment_id: refund.payment_id,
        amount: refund.amount / 100,
        currency: refund.currency,
        status: refund.status,
        created_at: refund.created_at,
        notes: refund.notes,
      };
    } catch (error: any) {
      logger.error('Failed to create refund:', error);
      throw new Error(`Refund creation failed: ${error.message}`);
    }
  }

  /**
   * Get refund details
   */
  async getRefundDetails(refundId: string): Promise<any> {
    if (!this.razorpay) {
      throw new Error('Payment service not configured');
    }

    try {
      const refund = await this.razorpay.refunds.fetch(refundId);
      
      return {
        id: refund.id,
        payment_id: refund.payment_id,
        amount: refund.amount / 100,
        currency: refund.currency,
        status: refund.status,
        created_at: refund.created_at,
        notes: refund.notes,
      };
    } catch (error: any) {
      logger.error('Failed to fetch refund details:', error);
      throw new Error(`Failed to fetch refund: ${error.message}`);
    }
  }

  /**
   * Verify webhook signature
   */
  verifyWebhookSignature(body: string, signature: string): boolean {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    
    if (!webhookSecret) {
      logger.warn('Webhook secret not configured');
      return false;
    }

    const expectedSignature = crypto
      .createHmac('sha256', webhookSecret)
      .update(body)
      .digest('hex');

    return expectedSignature === signature;
  }

  /**
   * Process webhook event
   */
  async processWebhookEvent(event: string, payload: any): Promise<void> {
    try {
      switch (event) {
        case 'payment.captured':
          await this.handlePaymentCaptured(payload.payment.entity);
          break;
        case 'payment.failed':
          await this.handlePaymentFailed(payload.payment.entity);
          break;
        case 'payment.authorized':
          await this.handlePaymentAuthorized(payload.payment.entity);
          break;
        case 'refund.processed':
          await this.handleRefundProcessed(payload.refund.entity);
          break;
        case 'refund.failed':
          await this.handleRefundFailed(payload.refund.entity);
          break;
        default:
          logger.info(`Unhandled webhook event: ${event}`);
      }
    } catch (error) {
      logger.error(`Webhook processing error for event ${event}:`, error);
      throw error;
    }
  }

  /**
   * Handle payment captured webhook
   */
  private async handlePaymentCaptured(payment: any): Promise<void> {
    const orderId = payment.notes?.order_id || payment.description;
    if (!orderId) {
      logger.warn('No order ID found in payment captured webhook');
      return;
    }

    await Order.findOneAndUpdate(
      { orderId },
      {
        paymentStatus: 'completed',
        orderStatus: 'processing',
        razorpayPaymentId: payment.id,
      }
    );

    logger.info(`Payment captured webhook processed: ${payment.id} for order ${orderId}`);
  }

  /**
   * Handle payment failed webhook
   */
  private async handlePaymentFailed(payment: any): Promise<void> {
    const orderId = payment.notes?.order_id || payment.description;
    if (!orderId) {
      logger.warn('No order ID found in payment failed webhook');
      return;
    }

    await Order.findOneAndUpdate(
      { orderId },
      {
        paymentStatus: 'failed',
        notes: payment.error_description || 'Payment failed',
      }
    );

    logger.info(`Payment failed webhook processed: ${payment.id} for order ${orderId}`);
  }

  /**
   * Handle payment authorized webhook
   */
  private async handlePaymentAuthorized(payment: any): Promise<void> {
    const orderId = payment.notes?.order_id || payment.description;
    if (!orderId) {
      logger.warn('No order ID found in payment authorized webhook');
      return;
    }

    // For auto-capture, this might not be needed
    // But you can add logic here if you're using manual capture
    logger.info(`Payment authorized webhook processed: ${payment.id} for order ${orderId}`);
  }

  /**
   * Handle refund processed webhook
   */
  private async handleRefundProcessed(refund: any): Promise<void> {
    const order = await Order.findOne({ razorpayPaymentId: refund.payment_id });
    if (!order) {
      logger.warn(`No order found for refund processed webhook: ${refund.payment_id}`);
      return;
    }

    await Order.findOneAndUpdate(
      { _id: order._id },
      {
        paymentStatus: 'refunded',
        orderStatus: 'cancelled',
        notes: `${order.notes || ''} | Refund processed: ${refund.id}`,
      }
    );

    logger.info(`Refund processed webhook handled: ${refund.id} for order ${order.orderId}`);
  }

  /**
   * Handle refund failed webhook
   */
  private async handleRefundFailed(refund: any): Promise<void> {
    const order = await Order.findOne({ razorpayPaymentId: refund.payment_id });
    if (!order) {
      logger.warn(`No order found for refund failed webhook: ${refund.payment_id}`);
      return;
    }

    logger.error(`Refund failed for order ${order.orderId}: ${refund.id}`);
    // You might want to notify admins or take other actions here
  }

  /**
   * Get payment statistics
   */
  async getPaymentStats(startDate?: Date, endDate?: Date): Promise<any> {
    if (!this.razorpay) {
      throw new Error('Payment service not configured');
    }

    try {
      const options: any = {
        count: 100,
      };

      if (startDate) {
        options.from = Math.floor(startDate.getTime() / 1000);
      }

      if (endDate) {
        options.to = Math.floor(endDate.getTime() / 1000);
      }

      const payments = await this.razorpay.payments.all(options);
      
      const stats = {
        totalPayments: payments.items.length,
        totalAmount: payments.items.reduce((sum: number, payment: any) => sum + payment.amount, 0) / 100,
        successfulPayments: payments.items.filter((p: any) => p.status === 'captured').length,
        failedPayments: payments.items.filter((p: any) => p.status === 'failed').length,
        pendingPayments: payments.items.filter((p: any) => p.status === 'created' || p.status === 'authorized').length,
        paymentMethods: payments.items.reduce((methods: any, payment: any) => {
          methods[payment.method] = (methods[payment.method] || 0) + 1;
          return methods;
        }, {}),
      };

      return stats;
    } catch (error: any) {
      logger.error('Failed to get payment stats:', error);
      throw new Error(`Failed to get payment statistics: ${error.message}`);
    }
  }

  /**
   * Check if service is configured
   */
  isServiceAvailable(): boolean {
    return this.isConfigured;
  }

  /**
   * Get Razorpay public key
   */
  getPublicKey(): string {
    return process.env.RAZORPAY_KEY_ID || '';
  }
}

export const paymentService = new PaymentService();
export default paymentService;