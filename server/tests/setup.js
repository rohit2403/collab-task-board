import { prisma } from '../src/config/prisma.js';
import { redis } from '../src/config/redis.js';

// Clean the database + Redis before the whole suite and after each test file.
// Requires a dedicated TEST database (see .env.test / README).
beforeAll(async () => {
  await resetDb();
});

afterAll(async () => {
  await resetDb();
  await prisma.$disconnect();
  await redis.quit();
});

export async function resetDb() {
  // Order matters due to FKs; onDelete cascades handle most of it.
  await prisma.activityLog.deleteMany();
  await prisma.card.deleteMany();
  await prisma.list.deleteMany();
  await prisma.boardMember.deleteMany();
  await prisma.board.deleteMany();
  await prisma.user.deleteMany();
  await redis.flushdb();
}
