import 'dotenv/config';
import http from 'http';
import app from './app.js';
import connectDB from './config/db.js';
import { initSocket } from './sockets/index.js';
import logger from './utils/logger.js';
import { expireIdleSessions } from './services/device.service.js';

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  await connectDB();

  const httpServer = http.createServer(app);
  initSocket(httpServer);

  // Free bags whose shopping session has been idle for 30 minutes.
  setInterval(async () => {
    try {
      const n = await expireIdleSessions(30);
      if (n) logger.info(`Expired ${n} idle shopping session(s)`);
    } catch (err) {
      logger.error(`Idle session cleanup failed: ${err.message}`);
    }
  }, 5 * 60 * 1000);

  httpServer.listen(PORT, () => {
    logger.info(`Smart E-Bag API listening on port ${PORT} [${process.env.NODE_ENV}]`);
  });
};

// Catch unhandled errors so the process fails loudly instead of hanging
// in a broken state.
process.on('unhandledRejection', (err) => {
  logger.error(`Unhandled Rejection: ${err.message}`);
  process.exit(1);
});

startServer();
