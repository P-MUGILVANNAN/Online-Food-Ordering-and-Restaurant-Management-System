import http from 'http';
import app from './app';
import { connectDatabase, disconnectDatabase } from './config/db';
import { env } from './config/env';
import { initSocketServer } from './sockets';

async function bootstrap() {
  try {
    await connectDatabase();
    console.log('Connected to MongoDB');

    const httpServer = http.createServer(app);
    initSocketServer(httpServer);

    httpServer.listen(env.PORT, () => {
      console.log(`RMS Backend running on http://localhost:${env.PORT}`);
      console.log(`Swagger Docs available at http://localhost:${env.PORT}/api-docs`);
    });

    const shutdown = async () => {
      console.log('Shutting down gracefully...');
      httpServer.close(async () => {
        await disconnectDatabase();
        process.exit(0);
      });
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

bootstrap();
