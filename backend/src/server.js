import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import app from './app.js';
import { checkConnection } from './database/db.js';
import { initSocketServer } from './socket.js';
import { initCallingWebSocketServer } from './modules/calling/callingWebSocket.js';
import { startCampaignScheduler, stopCampaignScheduler } from './services/campaignScheduler.js';
import { startImportWorker } from './workers/importWorker.js';
import { startCampaignWorker } from './workers/campaignWorker.js';
import logger from './utils/logger.js';
import dotenv from 'dotenv';

dotenv.config();

const PORT = parseInt(process.env.PORT || '5000', 10);
const RUN_STANDALONE_WORKER = process.env.RUN_STANDALONE_WORKER === 'true';

async function startServer() {
  logger.info('⚡ [Server] Checking database connection...');
  await checkConnection();

  const httpServer = http.createServer(app);
  initSocketServer(httpServer);
  initCallingWebSocketServer(httpServer);

  // Initialize automated background campaign scheduler
  startCampaignScheduler(15000);

  // Initialize automated background workers (if not running as separate worker processes)
  if (!RUN_STANDALONE_WORKER) {
    logger.info('⚙️ [Server] Starting embedded import & campaign background workers...');
    startImportWorker().catch(err => {
      logger.error('⚠️ [Server] Embedded import worker encountered error:', err.message);
    });
    startCampaignWorker().catch(err => {
      logger.error('⚠️ [Server] Embedded campaign worker encountered error:', err.message);
    });
  } else {
    logger.info('ℹ️ [Server] Running in standalone worker mode (Workers handled via dedicated PM2 processes)');
  }

  const listenWithFallback = (startPort, maxAttempts = 20) =>
    new Promise((resolve, reject) => {
      let currentPort = startPort;
      let attempts = 0;

      const onError = (err) => {
        if (err.code === 'EADDRINUSE' && attempts < maxAttempts) {
          attempts += 1;
          logger.warn(`⚠️ [Server] Port ${currentPort} is busy (EADDRINUSE), trying port ${currentPort + 1}...`);
          currentPort += 1;
          httpServer.listen(currentPort);
          return;
        }
        httpServer.removeListener('listening', onListening);
        reject(err);
      };

      const onListening = () => {
        httpServer.removeListener('error', onError);
        resolve(currentPort);
      };

      httpServer.on('error', onError);
      httpServer.once('listening', onListening);
      httpServer.listen(currentPort);
    });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ACTIVE_PORT_FILE = path.resolve(__dirname, '../.active_port');

const activePort = await listenWithFallback(PORT);
try {
  fs.writeFileSync(ACTIVE_PORT_FILE, String(activePort), 'utf8');
} catch (_) {}
logger.info(`✨ CampaignFlow Backend API listening on port ${activePort}`);
logger.info(`🌐 Health check available at http://localhost:${activePort}/api/health`);

  const handleShutdown = (signal) => {
    logger.info(`🛑 Received ${signal}. Shutting down gracefully...`);
    stopCampaignScheduler();
    httpServer.close(() => {
      logger.info('👋 Server closed. Exiting process.');
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => handleShutdown('SIGTERM'));
  process.on('SIGINT', () => handleShutdown('SIGINT'));
}

startServer().catch(err => {
  logger.error('❌ Failed to start CampaignFlow backend:', err);
  process.exit(1);
});
