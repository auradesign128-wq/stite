import { Request, Response } from 'express';
import { logger } from './logger';

interface Metrics {
  requests: {
    total: number;
    success: number;
    errors: number;
    byMethod: Record<string, number>;
    byRoute: Record<string, number>;
  };
  responseTime: {
    total: number;
    count: number;
    average: number;
  };
  errors: {
    total: number;
    byType: Record<string, number>;
  };
  uptime: number;
  memory: NodeJS.MemoryUsage;
}

class MetricsCollector {
  private metrics: Metrics = {
    requests: {
      total: 0,
      success: 0,
      errors: 0,
      byMethod: {},
      byRoute: {},
    },
    responseTime: {
      total: 0,
      count: 0,
      average: 0,
    },
    errors: {
      total: 0,
      byType: {},
    },
    uptime: 0,
    memory: process.memoryUsage(),
  };

  private startTime = Date.now();

  recordRequest(req: Request, res: Response, responseTime: number): void {
    this.metrics.requests.total++;
    
    // Record by method
    const method = req.method;
    this.metrics.requests.byMethod[method] = (this.metrics.requests.byMethod[method] || 0) + 1;
    
    // Record by route
    const route = req.route?.path || req.path;
    this.metrics.requests.byRoute[route] = (this.metrics.requests.byRoute[route] || 0) + 1;
    
    // Record response time
    this.metrics.responseTime.total += responseTime;
    this.metrics.responseTime.count++;
    this.metrics.responseTime.average = this.metrics.responseTime.total / this.metrics.responseTime.count;
    
    // Record success/error
    if (res.statusCode >= 200 && res.statusCode < 400) {
      this.metrics.requests.success++;
    } else {
      this.metrics.requests.errors++;
    }
  }

  recordError(error: Error, type?: string): void {
    this.metrics.errors.total++;
    const errorType = type || error.constructor.name;
    this.metrics.errors.byType[errorType] = (this.metrics.errors.byType[errorType] || 0) + 1;
  }

  getMetrics(): Metrics {
    return {
      ...this.metrics,
      uptime: Date.now() - this.startTime,
      memory: process.memoryUsage(),
    };
  }

  getHealthStatus(): {
    status: 'healthy' | 'degraded' | 'unhealthy';
    checks: Record<string, boolean>;
    metrics: Metrics;
  } {
    const metrics = this.getMetrics();
    const checks = {
      memoryUsage: metrics.memory.heapUsed < 500 * 1024 * 1024, // Less than 500MB
      errorRate: metrics.requests.total > 0 ? (metrics.requests.errors / metrics.requests.total) < 0.1 : true, // Less than 10% error rate
      responseTime: metrics.responseTime.average < 1000, // Less than 1 second average
    };

    const healthyChecks = Object.values(checks).filter(Boolean).length;
    const totalChecks = Object.keys(checks).length;

    let status: 'healthy' | 'degraded' | 'unhealthy';
    if (healthyChecks === totalChecks) {
      status = 'healthy';
    } else if (healthyChecks >= totalChecks / 2) {
      status = 'degraded';
    } else {
      status = 'unhealthy';
    }

    return {
      status,
      checks,
      metrics,
    };
  }

  reset(): void {
    this.metrics = {
      requests: {
        total: 0,
        success: 0,
        errors: 0,
        byMethod: {},
        byRoute: {},
      },
      responseTime: {
        total: 0,
        count: 0,
        average: 0,
      },
      errors: {
        total: 0,
        byType: {},
      },
      uptime: 0,
      memory: process.memoryUsage(),
    };
    this.startTime = Date.now();
  }
}

export const metricsCollector = new MetricsCollector();

// Middleware to collect metrics
export const metricsMiddleware = (req: Request, res: Response, next: Function) => {
  const startTime = Date.now();
  
  res.on('finish', () => {
    const responseTime = Date.now() - startTime;
    metricsCollector.recordRequest(req, res, responseTime);
  });
  
  next();
};

// Log metrics periodically
if (process.env.NODE_ENV === 'production') {
  setInterval(() => {
    const health = metricsCollector.getHealthStatus();
    logger.info('System Health Check', {
      status: health.status,
      uptime: health.metrics.uptime,
      requests: health.metrics.requests.total,
      errorRate: health.metrics.requests.total > 0 
        ? (health.metrics.requests.errors / health.metrics.requests.total * 100).toFixed(2) + '%'
        : '0%',
      avgResponseTime: health.metrics.responseTime.average.toFixed(2) + 'ms',
      memoryUsage: (health.metrics.memory.heapUsed / 1024 / 1024).toFixed(2) + 'MB',
    });
  }, 60000); // Every minute
}

export default metricsCollector;