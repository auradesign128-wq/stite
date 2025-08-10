import nodemailer from 'nodemailer';
import { logger } from '../utils/logger';

interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

interface OrderConfirmationData {
  orderId: string;
  customerName: string;
  customerEmail: string;
  items: Array<{
    name: string;
    quantity: number;
    price: number;
    size: string;
  }>;
  total: number;
  shippingAddress: {
    firstName: string;
    lastName: string;
    address: string;
    city: string;
    state: string;
    pinCode: string;
  };
}

class EmailService {
  private transporter: nodemailer.Transporter | null = null;

  constructor() {
    this.initializeTransporter();
  }

  private initializeTransporter() {
    if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
      logger.warn('Email service not configured - SMTP credentials missing');
      return;
    }

    this.transporter = nodemailer.createTransporter({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587'),
      secure: process.env.SMTP_PORT === '465',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });

    // Verify connection
    this.transporter.verify((error, success) => {
      if (error) {
        logger.error('Email service connection failed:', error);
        this.transporter = null;
      } else {
        logger.info('Email service connected successfully');
      }
    });
  }

  async sendEmail(options: EmailOptions): Promise<boolean> {
    if (!this.transporter) {
      logger.warn('Email service not available');
      return false;
    }

    try {
      const mailOptions = {
        from: `"TrustyLads" <${process.env.SMTP_USER}>`,
        to: options.to,
        subject: options.subject,
        html: options.html,
        text: options.text,
      };

      await this.transporter.sendMail(mailOptions);
      logger.info(`Email sent successfully to ${options.to}`);
      return true;
    } catch (error) {
      logger.error('Failed to send email:', error);
      return false;
    }
  }

  async sendOrderConfirmation(data: OrderConfirmationData): Promise<boolean> {
    const html = this.generateOrderConfirmationHTML(data);
    const text = this.generateOrderConfirmationText(data);

    return this.sendEmail({
      to: data.customerEmail,
      subject: `Order Confirmation - ${data.orderId}`,
      html,
      text,
    });
  }

  async sendOrderStatusUpdate(
    email: string,
    orderId: string,
    status: string,
    trackingId?: string
  ): Promise<boolean> {
    const html = this.generateStatusUpdateHTML(orderId, status, trackingId);
    const text = this.generateStatusUpdateText(orderId, status, trackingId);

    return this.sendEmail({
      to: email,
      subject: `Order Update - ${orderId}`,
      html,
      text,
    });
  }

  private generateOrderConfirmationHTML(data: OrderConfirmationData): string {
    const itemsHTML = data.items
      .map(
        (item) => `
        <tr>
          <td style="padding: 10px; border-bottom: 1px solid #eee;">${item.name}</td>
          <td style="padding: 10px; border-bottom: 1px solid #eee; text-align: center;">${item.size}</td>
          <td style="padding: 10px; border-bottom: 1px solid #eee; text-align: center;">${item.quantity}</td>
          <td style="padding: 10px; border-bottom: 1px solid #eee; text-align: right;">₹${item.price.toLocaleString()}</td>
          <td style="padding: 10px; border-bottom: 1px solid #eee; text-align: right;">₹${(item.price * item.quantity).toLocaleString()}</td>
        </tr>
      `
      )
      .join('');

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Order Confirmation</title>
      </head>
      <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: #000; color: #fff; padding: 20px; text-align: center; margin-bottom: 30px;">
          <h1 style="margin: 0; display: flex; align-items: center; justify-content: center; gap: 10px;">
            <span style="background: #fbbf24; color: #000; padding: 5px 10px; border-radius: 4px; font-weight: bold;">TL</span>
            TrustyLads
          </h1>
        </div>
        
        <div style="background: #f8f9fa; padding: 20px; border-radius: 8px; margin-bottom: 30px;">
          <h2 style="color: #000; margin-top: 0;">Order Confirmed! 🎉</h2>
          <p>Hi ${data.customerName || 'Valued Customer'},</p>
          <p>Thank you for your order! We've received your payment and will start processing your order shortly.</p>
          <p><strong>Order ID:</strong> ${data.orderId}</p>
        </div>

        <h3>Order Details</h3>
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 30px;">
          <thead>
            <tr style="background: #f8f9fa;">
              <th style="padding: 10px; text-align: left; border-bottom: 2px solid #ddd;">Item</th>
              <th style="padding: 10px; text-align: center; border-bottom: 2px solid #ddd;">Size</th>
              <th style="padding: 10px; text-align: center; border-bottom: 2px solid #ddd;">Qty</th>
              <th style="padding: 10px; text-align: right; border-bottom: 2px solid #ddd;">Price</th>
              <th style="padding: 10px; text-align: right; border-bottom: 2px solid #ddd;">Total</th>
            </tr>
          </thead>
          <tbody>
            ${itemsHTML}
          </tbody>
          <tfoot>
            <tr style="background: #f8f9fa; font-weight: bold;">
              <td colspan="4" style="padding: 15px; text-align: right; border-top: 2px solid #ddd;">Order Total:</td>
              <td style="padding: 15px; text-align: right; border-top: 2px solid #ddd;">₹${data.total.toLocaleString()}</td>
            </tr>
          </tfoot>
        </table>

        <h3>Shipping Address</h3>
        <div style="background: #f8f9fa; padding: 15px; border-radius: 8px; margin-bottom: 30px;">
          <p style="margin: 0;">
            ${data.shippingAddress.firstName} ${data.shippingAddress.lastName}<br>
            ${data.shippingAddress.address}<br>
            ${data.shippingAddress.city}, ${data.shippingAddress.state} - ${data.shippingAddress.pinCode}
          </p>
        </div>

        <div style="background: #fbbf24; color: #000; padding: 15px; border-radius: 8px; margin-bottom: 30px;">
          <p style="margin: 0; font-weight: bold;">📦 Your order will arrive in our signature neon yellow box!</p>
          <p style="margin: 5px 0 0 0; font-size: 14px;">Estimated delivery: 5-7 business days</p>
        </div>

        <div style="text-align: center; margin-bottom: 30px;">
          <a href="${process.env.FRONTEND_URL}/track?orderId=${data.orderId}" 
             style="background: #000; color: #fff; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block; font-weight: bold;">
            Track Your Order
          </a>
        </div>

        <div style="border-top: 1px solid #ddd; padding-top: 20px; text-align: center; color: #666; font-size: 14px;">
          <p>Need help? Contact us:</p>
          <p>
            <a href="https://wa.me/919876543210" style="color: #25d366; text-decoration: none;">WhatsApp Support</a> | 
            <a href="mailto:support@trustylads.com" style="color: #666; text-decoration: none;">support@trustylads.com</a>
          </p>
          <p style="margin-top: 20px;">&copy; 2025 TrustyLads. All rights reserved.</p>
        </div>
      </body>
      </html>
    `;
  }

  private generateOrderConfirmationText(data: OrderConfirmationData): string {
    const itemsText = data.items
      .map((item) => `${item.name} (${item.size}) x${item.quantity} - ₹${(item.price * item.quantity).toLocaleString()}`)
      .join('\n');

    return `
TrustyLads - Order Confirmation

Hi ${data.customerName || 'Valued Customer'},

Thank you for your order! We've received your payment and will start processing your order shortly.

Order ID: ${data.orderId}

Order Details:
${itemsText}

Order Total: ₹${data.total.toLocaleString()}

Shipping Address:
${data.shippingAddress.firstName} ${data.shippingAddress.lastName}
${data.shippingAddress.address}
${data.shippingAddress.city}, ${data.shippingAddress.state} - ${data.shippingAddress.pinCode}

Your order will arrive in our signature neon yellow box!
Estimated delivery: 5-7 business days

Track your order: ${process.env.FRONTEND_URL}/track?orderId=${data.orderId}

Need help?
WhatsApp: +91 98765 43210
Email: support@trustylads.com

© 2025 TrustyLads. All rights reserved.
    `;
  }

  private generateStatusUpdateHTML(orderId: string, status: string, trackingId?: string): string {
    const statusMessages = {
      processing: 'Your order is being prepared for shipment.',
      shipped: 'Your order has been shipped and is on its way!',
      delivered: 'Your order has been delivered successfully!',
      cancelled: 'Your order has been cancelled.',
    };

    const message = statusMessages[status as keyof typeof statusMessages] || `Your order status has been updated to ${status}.`;

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Order Update</title>
      </head>
      <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: #000; color: #fff; padding: 20px; text-align: center; margin-bottom: 30px;">
          <h1 style="margin: 0; display: flex; align-items: center; justify-content: center; gap: 10px;">
            <span style="background: #fbbf24; color: #000; padding: 5px 10px; border-radius: 4px; font-weight: bold;">TL</span>
            TrustyLads
          </h1>
        </div>
        
        <div style="background: #f8f9fa; padding: 20px; border-radius: 8px; margin-bottom: 30px;">
          <h2 style="color: #000; margin-top: 0;">Order Update</h2>
          <p><strong>Order ID:</strong> ${orderId}</p>
          <p><strong>Status:</strong> ${status.charAt(0).toUpperCase() + status.slice(1)}</p>
          <p>${message}</p>
          ${trackingId ? `<p><strong>Tracking ID:</strong> ${trackingId}</p>` : ''}
        </div>

        <div style="text-align: center; margin-bottom: 30px;">
          <a href="${process.env.FRONTEND_URL}/track?orderId=${orderId}" 
             style="background: #000; color: #fff; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block; font-weight: bold;">
            Track Your Order
          </a>
        </div>

        <div style="border-top: 1px solid #ddd; padding-top: 20px; text-align: center; color: #666; font-size: 14px;">
          <p>Need help? Contact us:</p>
          <p>
            <a href="https://wa.me/919876543210" style="color: #25d366; text-decoration: none;">WhatsApp Support</a> | 
            <a href="mailto:support@trustylads.com" style="color: #666; text-decoration: none;">support@trustylads.com</a>
          </p>
          <p style="margin-top: 20px;">&copy; 2025 TrustyLads. All rights reserved.</p>
        </div>
      </body>
      </html>
    `;
  }

  private generateStatusUpdateText(orderId: string, status: string, trackingId?: string): string {
    const statusMessages = {
      processing: 'Your order is being prepared for shipment.',
      shipped: 'Your order has been shipped and is on its way!',
      delivered: 'Your order has been delivered successfully!',
      cancelled: 'Your order has been cancelled.',
    };

    const message = statusMessages[status as keyof typeof statusMessages] || `Your order status has been updated to ${status}.`;

    return `
TrustyLads - Order Update

Order ID: ${orderId}
Status: ${status.charAt(0).toUpperCase() + status.slice(1)}

${message}
${trackingId ? `Tracking ID: ${trackingId}` : ''}

Track your order: ${process.env.FRONTEND_URL}/track?orderId=${orderId}

Need help?
WhatsApp: +91 98765 43210
Email: support@trustylads.com

© 2025 TrustyLads. All rights reserved.
    `;
  }
}

export const emailService = new EmailService();
export default emailService;