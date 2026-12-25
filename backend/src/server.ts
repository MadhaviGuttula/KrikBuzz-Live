import http from 'http';
import 'dotenv/config';
import app from './app';
import { initSocketServer } from './socket/socketServer';
import { ensureDemoMatch, startSimulator } from './services/simulator';
import prisma from './db';

const PORT = parseInt(process.env.PORT || '4000', 10);

async function main() {
  // Run DB migrations / ensure schema is up to date
  // (prisma migrate deploy is run as a separate step in production)

  // Ensure demo match exists
  await ensureDemoMatch();

  // Create HTTP server and attach Socket.IO
  const httpServer = http.createServer(app);
  initSocketServer(httpServer);

  httpServer.listen(PORT, () => {
    console.log(`\n🏏 KrikBuzz Live backend running on http://localhost:${PORT}`);
    console.log(`   WebSocket path: ws://localhost:${PORT}/ws`);
    console.log(`   Health: http://localhost:${PORT}/api/health\n`);
  });

  // Start the continuous demo match simulator
  startSimulator();

  // Graceful shutdown
  const shutdown = async (signal: string) => {
    console.log(`\n[shutdown] Received ${signal}. Closing...`);
    httpServer.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  console.error('[startup] Fatal error:', err);
  process.exit(1);
});
