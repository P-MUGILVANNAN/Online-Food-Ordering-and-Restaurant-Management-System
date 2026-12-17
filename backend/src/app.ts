import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import mongoSanitize from 'express-mongo-sanitize';
import rateLimit from 'express-rate-limit';
import path from 'path';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env';
import { swaggerSpec } from './config/swagger';
import { errorHandler, notFoundHandler } from './middleware/error.middleware';

import authRoutes from './routes/auth.routes';
import usersRoutes from './routes/users.routes';
import branchesRoutes from './routes/branches.routes';
import catalogRoutes from './routes/catalog.routes';
import cartRoutes from './routes/cart.routes';
import ordersRoutes from './routes/orders.routes';
import paymentsRoutes from './routes/payments.routes';
import engagementRoutes from './routes/engagement.routes';
import tablesRoutes from './routes/tables.routes';
import inventoryRoutes from './routes/inventory.routes';
import hrRoutes from './routes/hr.routes';
import deliveriesRoutes from './routes/deliveries.routes';
import operationsRoutes from './routes/operations.routes';

const app = express();

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(
  cors({
    origin: env.CLIENT_URL,
    credentials: true,
  })
);
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(mongoSanitize());

if (env.NODE_ENV !== 'test') {
  app.use(
    '/api/v1/auth',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 100,
      standardHeaders: true,
      legacyHeaders: false,
    })
  );
  app.use(
    '/api/v1',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 1000,
      standardHeaders: true,
      legacyHeaders: false,
    })
  );
}

// Serve uploaded food images in local dev fallback mode
app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')));

// Health check
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'rms-backend', timestamp: new Date().toISOString() });
});

// Swagger Documentation
app.get('/api-docs.json', (_req, res) => res.json(swaggerSpec));
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

// API v1 Routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1', usersRoutes);
app.use('/api/v1/branches', branchesRoutes);
app.use('/api/v1', catalogRoutes);
app.use('/api/v1', cartRoutes);
app.use('/api/v1', ordersRoutes);
app.use('/api/v1', paymentsRoutes);
app.use('/api/v1', engagementRoutes);
app.use('/api/v1', tablesRoutes);
app.use('/api/v1', inventoryRoutes);
app.use('/api/v1', hrRoutes);
app.use('/api/v1', deliveriesRoutes);
app.use('/api/v1', operationsRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
