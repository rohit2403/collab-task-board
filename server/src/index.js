import http from 'node:http';
import { createApp } from './app.js';
import { initSockets } from './sockets/index.js';
import { env } from './config/env.js';
import { prisma } from './config/prisma.js';

const app = createApp();
const httpServer = http.createServer(app);

initSockets(httpServer);

httpServer.listen(env.port, () => {
  console.log(`🚀 API + WebSocket server listening on http://localhost:${env.port}`);
  console.log(`   Allowed origins: ${env.clientOrigins.join(', ')}`);
});

// Graceful shutdown.
async function shutdown(signal) {
  console.log(`\n${signal} received, shutting down...`);
  httpServer.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
