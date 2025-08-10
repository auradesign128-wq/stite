import crypto from 'crypto';

export class OrderIdGenerator {
  private static counter = 0;
  private static lastTimestamp = 0;

  /**
   * Generate a unique order ID with format: TL{YYYYMMDD}{HHMMSS}{COUNTER}
   * Example: TL20241215143022001
   */
  static generateOrderId(): string {
    const now = new Date();
    const timestamp = now.getTime();
    
    // Reset counter if we're in a new millisecond
    if (timestamp !== this.lastTimestamp) {
      this.counter = 0;
      this.lastTimestamp = timestamp;
    } else {
      this.counter++;
    }

    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');
    const counter = String(this.counter).padStart(3, '0');

    return `TL${year}${month}${day}${hours}${minutes}${seconds}${counter}`;
  }

  /**
   * Generate a tracking ID for shipments
   * Format: TLT{random 8 chars}{timestamp last 4 digits}
   */
  static generateTrackingId(): string {
    const randomChars = crypto.randomBytes(4).toString('hex').toUpperCase();
    const timestamp = Date.now().toString().slice(-4);
    return `TLT${randomChars}${timestamp}`;
  }

  /**
   * Generate a payment reference ID
   * Format: PAY{timestamp}{random 4 chars}
   */
  static generatePaymentReference(): string {
    const timestamp = Date.now().toString().slice(-8);
    const randomChars = crypto.randomBytes(2).toString('hex').toUpperCase();
    return `PAY${timestamp}${randomChars}`;
  }

  /**
   * Validate order ID format
   */
  static validateOrderId(orderId: string): boolean {
    const orderIdRegex = /^TL\d{14}\d{3}$/;
    return orderIdRegex.test(orderId);
  }

  /**
   * Extract date from order ID
   */
  static extractDateFromOrderId(orderId: string): Date | null {
    if (!this.validateOrderId(orderId)) {
      return null;
    }

    try {
      const dateTimeStr = orderId.substring(2, 16); // Remove TL prefix and counter
      const year = parseInt(dateTimeStr.substring(0, 4));
      const month = parseInt(dateTimeStr.substring(4, 6)) - 1; // Month is 0-indexed
      const day = parseInt(dateTimeStr.substring(6, 8));
      const hours = parseInt(dateTimeStr.substring(8, 10));
      const minutes = parseInt(dateTimeStr.substring(10, 12));
      const seconds = parseInt(dateTimeStr.substring(12, 14));

      return new Date(year, month, day, hours, minutes, seconds);
    } catch (error) {
      return null;
    }
  }

  /**
   * Generate a short order reference for customer display
   * Format: TL-XXXXX (last 5 digits of order ID)
   */
  static generateShortReference(orderId: string): string {
    if (!this.validateOrderId(orderId)) {
      return orderId;
    }
    return `TL-${orderId.slice(-5)}`;
  }
}

export default OrderIdGenerator;