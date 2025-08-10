import { v2 as cloudinary } from 'cloudinary';
import multer from 'multer';
import { Request } from 'express';
import { logger } from '../utils/logger';

// Configure Cloudinary
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

interface UploadResult {
  url: string;
  publicId: string;
  width: number;
  height: number;
  format: string;
  bytes: number;
}

class ImageService {
  private isConfigured: boolean;

  constructor() {
    this.isConfigured = !!(
      process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
    );

    if (!this.isConfigured) {
      logger.warn('Cloudinary not configured - image upload service unavailable');
    }
  }

  /**
   * Configure multer for handling file uploads
   */
  getMulterConfig() {
    return multer({
      storage: multer.memoryStorage(),
      limits: {
        fileSize: 5 * 1024 * 1024, // 5MB limit
      },
      fileFilter: (req: Request, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
        // Check file type
        if (file.mimetype.startsWith('image/')) {
          cb(null, true);
        } else {
          cb(new Error('Only image files are allowed'));
        }
      },
    });
  }

  /**
   * Upload image to Cloudinary
   */
  async uploadImage(
    buffer: Buffer,
    options: {
      folder?: string;
      publicId?: string;
      transformation?: any;
    } = {}
  ): Promise<UploadResult> {
    if (!this.isConfigured) {
      throw new Error('Image upload service not configured');
    }

    try {
      const uploadOptions: any = {
        resource_type: 'image',
        folder: options.folder || 'trustylads',
        quality: 'auto:good',
        fetch_format: 'auto',
      };

      if (options.publicId) {
        uploadOptions.public_id = options.publicId;
      }

      if (options.transformation) {
        uploadOptions.transformation = options.transformation;
      }

      const result = await new Promise<any>((resolve, reject) => {
        cloudinary.uploader.upload_stream(
          uploadOptions,
          (error, result) => {
            if (error) reject(error);
            else resolve(result);
          }
        ).end(buffer);
      });

      logger.info(`Image uploaded successfully: ${result.public_id}`);

      return {
        url: result.secure_url,
        publicId: result.public_id,
        width: result.width,
        height: result.height,
        format: result.format,
        bytes: result.bytes,
      };
    } catch (error) {
      logger.error('Image upload failed:', error);
      throw new Error('Failed to upload image');
    }
  }

  /**
   * Upload multiple images
   */
  async uploadMultipleImages(
    files: Express.Multer.File[],
    options: {
      folder?: string;
      transformation?: any;
    } = {}
  ): Promise<UploadResult[]> {
    const uploadPromises = files.map((file, index) =>
      this.uploadImage(file.buffer, {
        ...options,
        publicId: `${Date.now()}_${index}`,
      })
    );

    return Promise.all(uploadPromises);
  }

  /**
   * Delete image from Cloudinary
   */
  async deleteImage(publicId: string): Promise<boolean> {
    if (!this.isConfigured) {
      logger.warn('Image service not configured - cannot delete image');
      return false;
    }

    try {
      const result = await cloudinary.uploader.destroy(publicId);
      
      if (result.result === 'ok') {
        logger.info(`Image deleted successfully: ${publicId}`);
        return true;
      } else {
        logger.warn(`Failed to delete image: ${publicId} - ${result.result}`);
        return false;
      }
    } catch (error) {
      logger.error('Image deletion failed:', error);
      return false;
    }
  }

  /**
   * Delete multiple images
   */
  async deleteMultipleImages(publicIds: string[]): Promise<{ success: string[]; failed: string[] }> {
    const results = await Promise.allSettled(
      publicIds.map(publicId => this.deleteImage(publicId))
    );

    const success: string[] = [];
    const failed: string[] = [];

    results.forEach((result, index) => {
      if (result.status === 'fulfilled' && result.value) {
        success.push(publicIds[index]);
      } else {
        failed.push(publicIds[index]);
      }
    });

    return { success, failed };
  }

  /**
   * Generate optimized image URL with transformations
   */
  getOptimizedImageUrl(
    publicId: string,
    options: {
      width?: number;
      height?: number;
      crop?: string;
      quality?: string;
      format?: string;
    } = {}
  ): string {
    if (!this.isConfigured) {
      return publicId; // Return original if not configured
    }

    const transformations: string[] = [];

    if (options.width) transformations.push(`w_${options.width}`);
    if (options.height) transformations.push(`h_${options.height}`);
    if (options.crop) transformations.push(`c_${options.crop}`);
    if (options.quality) transformations.push(`q_${options.quality}`);
    if (options.format) transformations.push(`f_${options.format}`);

    const transformationString = transformations.length > 0 ? transformations.join(',') + '/' : '';

    return `https://res.cloudinary.com/${process.env.CLOUDINARY_CLOUD_NAME}/image/upload/${transformationString}${publicId}`;
  }

  /**
   * Get image info from Cloudinary
   */
  async getImageInfo(publicId: string): Promise<any> {
    if (!this.isConfigured) {
      throw new Error('Image service not configured');
    }

    try {
      const result = await cloudinary.api.resource(publicId);
      return {
        publicId: result.public_id,
        url: result.secure_url,
        width: result.width,
        height: result.height,
        format: result.format,
        bytes: result.bytes,
        createdAt: result.created_at,
      };
    } catch (error) {
      logger.error('Failed to get image info:', error);
      throw new Error('Failed to get image information');
    }
  }

  /**
   * Generate product image variants
   */
  async generateProductImageVariants(publicId: string): Promise<{
    thumbnail: string;
    small: string;
    medium: string;
    large: string;
    original: string;
  }> {
    return {
      thumbnail: this.getOptimizedImageUrl(publicId, { width: 150, height: 150, crop: 'fill', quality: 'auto' }),
      small: this.getOptimizedImageUrl(publicId, { width: 300, height: 400, crop: 'fill', quality: 'auto' }),
      medium: this.getOptimizedImageUrl(publicId, { width: 600, height: 800, crop: 'fill', quality: 'auto' }),
      large: this.getOptimizedImageUrl(publicId, { width: 1200, height: 1600, crop: 'fill', quality: 'auto' }),
      original: this.getOptimizedImageUrl(publicId, { quality: 'auto' }),
    };
  }

  /**
   * Check if service is configured
   */
  isServiceAvailable(): boolean {
    return this.isConfigured;
  }
}

export const imageService = new ImageService();
export default imageService;