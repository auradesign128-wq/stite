import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import { metricsCollector } from '../utils/metrics';
import { redisClient } from '../utils/redis';
import { asyncHandler } from '../middleware/errorHandler';

const router = Router();

// Basic health check
router.get('/', asyncHandler(async (req: Request, res: Response) => {
  const health = metricsCollector.getHealthStatus();
  
  res.status(health.status === 'healthy' ? 200 : 503).json({
    success: true,
    status: health.status,
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV || 'development',
  });
}));

// Detailed health check with dependencies
router.get('/detailed', asyncHandler(async (req: Request, res: Response) => {
  const health = metricsCollector.getHealthStatus();
  
  // Check MongoDB connection
  const mongoStatus = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
  
  // Check Redis connection (if configured)
  const redisStatus = process.env.REDIS_URL ? 
    (redisClient.isHealthy() ? 'connected' : 'disconnected') : 'not_configured';
  
  const detailedHealth = {
    success: true,
    status: health.status,
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV || 'development',
    version: process.env.npm_package_version || '1.0.0',
    dependencies: {
      mongodb: {
        status: mongoStatus,
        readyState: mongoose.connection.readyState,
      },
      redis: {
        status: redisStatus,
      },
    },
    system: {
      memory: process.memoryUsage(),
      cpu: process.cpuUsage(),
      platform: process.platform,
      nodeVersion: process.version,
    },
    metrics: health.metrics,
    checks: health.checks,
  };
  
  const statusCode = health.status === 'healthy' ? 200 : 
                    health.status === 'degraded' ? 200 : 503;
  
  res.status(statusCode).json(detailedHealth);
}));

// Readiness probe (for Kubernetes)
router.get('/ready', asyncHandler(async (req: Request, res: Response) => {
  const isReady = mongoose.connection.readyState === 1;
  
  if (isReady) {
    res.status(200).json({
      success: true,
      message: 'Service is ready',
      timestamp: new Date().toISOString(),
    });
  } else {
    res.status(503).json({
      success: false,
      message: 'Service is not ready',
      timestamp: new Date().toISOString(),
    });
  }
}));

// Liveness probe (for Kubernetes)
router.get('/live', asyncHandler(async (req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: 'Service is alive',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
}));

export default router;