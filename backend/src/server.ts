import 'dotenv/config';
import http from 'http';
import { createApp } from './app.js';
import { connectDB } from './config/db.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { startCronJobs } from './services/cron.service.js';
import { initSockets } from './sockets/index.js';

async function main() {
  await connectDB();
  logger.info('MongoDB connected');

  const app = createApp();
  const server = http.createServer(app);

  initSockets(server);
  startCronJobs();

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      logger.error(
        `Port ${env.PORT} is already in use. You likely have another "npm run dev" still running — press Ctrl+C in other terminals, or run: lsof -ti:${env.PORT} | xargs kill -9`,
      );
      process.exit(1);
    }
    logger.error('Server failed to start', { err });
    process.exit(1);
  });

  server.listen(env.PORT, () => {
    logger.info(`Server listening on port ${env.PORT}`);
  });

  const shutdown = async (signal: string) => {
    logger.info(`${signal} received — shutting down`);
    server.close(() => process.exit(0));
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  logger.error('Failed to start server', { err });
  process.exit(1);
});
