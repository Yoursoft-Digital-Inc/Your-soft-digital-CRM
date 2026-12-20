import express, { Application, Request, Response } from 'express';
import helmet from 'helmet';
import compression from 'compression';
import { config } from './config';
import { readReleaseId } from './common/utils/release';

// Middleware imports
import {
  corsMiddleware,
  corsErrorHandler,
  requestId,
  requestLogger,
  requestTiming,
  requestLocalization,
  defaultRateLimiter,
  errorHandler,
  notFoundHandler,
} from './common/middleware';

// Route imports
import { registerRoutes } from './routes';
import { uploadsRouter } from './routes/uploads.routes';
import { stripeWebhookRouter } from './modules/stripe/stripe.webhook';

// Swagger
import { setupSwagger } from './config/swagger';

// Automation engine
import { automationService } from './modules/automation/automation.service';
import { leadSourceSyncScheduler } from './modules/lead-sources/lead-source-sync.scheduler';

/**
 * Create and configure Express application
 */
export function createApp(): Application {
  const app = express();
  const release = readReleaseId();

  // =========================================================================
  // TRUST PROXY (required for correct client IP behind Nginx/reverse proxy)
  // Without this, req.ip returns the proxy's IP → rate limiting blocks ALL users
  // =========================================================================
  // Only believe X-Forwarded-For when the request really came through a proxy on this machine or
  // a private network (nginx). A client hitting the port directly cannot fake its IP this way.
  app.set('trust proxy', 'loopback, linklocal, uniquelocal');

  // =========================================================================
  // SECURITY MIDDLEWARE
  // =========================================================================

  // Helmet for security headers
  app.use(
    helmet({
      contentSecurityPolicy: config.app.isProduction ? undefined : false,
      crossOriginEmbedderPolicy: false,
    })
  );

  // CORS
  app.use(corsMiddleware);
  app.use(corsErrorHandler);

  // =========================================================================
  // PARSING MIDDLEWARE
  // =========================================================================

  // Body parsing
  app.use('/api/v1/webhooks/stripe', stripeWebhookRouter);
  app.use(express.json({ limit: '15mb' }));
  app.use(express.urlencoded({ extended: true, limit: '15mb' }));

  // Compression
  app.use(compression());

  // =========================================================================
  // REQUEST TRACKING MIDDLEWARE
  // =========================================================================

  // Request ID
  app.use(requestId);

  // Request timing
  app.use(requestTiming);

  // Request logging
  app.use(requestLogger);

  // Per-user browser locale and timezone
  app.use(requestLocalization);

  // =========================================================================
  // RATE LIMITING
  // =========================================================================

  // Apply default rate limiter to all routes
  app.use(defaultRateLimiter);

  app.use('/uploads', uploadsRouter);

  // =========================================================================
  // HEALTH CHECK (before auth)
  // =========================================================================

  app.get('/health', (req: Request, res: Response) => {
    res.status(200).json({
      success: true,
      message: 'OK',
      timestamp: new Date().toISOString(),
      environment: config.app.env,
    });
  });

  app.get('/api/health', async (req: Request, res: Response) => {
    try {
      // Check database connection
      const { checkDatabaseHealth } = await import('./config/database');
      const dbHealthy = await checkDatabaseHealth();

      res.status(dbHealthy ? 200 : 503).json({
        success: dbHealthy,
        message: dbHealthy ? 'All systems operational' : 'Database connection failed',
        timestamp: new Date().toISOString(),
        environment: config.app.env,
        version: process.env.npm_package_version || '1.0.0',
        release,
        services: {
          database: dbHealthy ? 'healthy' : 'unhealthy',
        },
      });
    } catch (error) {
      res.status(503).json({
        success: false,
        message: 'Health check failed',
        timestamp: new Date().toISOString(),
      });
    }
  });

  // =========================================================================
  // API DOCUMENTATION
  // =========================================================================

  if (!config.app.isProduction) {
    setupSwagger(app);
  }

  // =========================================================================
  // AUTOMATION ENGINE (must initialize before routes)
  // =========================================================================

  automationService.initialize();

  // =========================================================================
  // LIFECYCLE CRON (daily AT_RISK evaluation per tenant)
  // =========================================================================

  const { lifecycleCronService } = require('./common/services/lifecycle-cron.service');
  lifecycleCronService.start();

  // =========================================================================
  // LEAD SOURCE API SYNC SCHEDULER (poll connected lead source APIs)
  // =========================================================================

  leadSourceSyncScheduler.start();

  // =========================================================================
  // API ROUTES
  // =========================================================================

  registerRoutes(app);

  // =========================================================================
  // ERROR HANDLING
  // =========================================================================

  // 404 handler
  app.use(notFoundHandler);

  // Global error handler
  app.use(errorHandler);

  return app;
}

// Export configured app
export const app = createApp();
