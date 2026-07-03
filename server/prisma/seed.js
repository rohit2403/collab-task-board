import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('password123', 12);

  const alice = await prisma.user.upsert({
    where: { email: 'alice@example.com' },
    update: {},
    create: { email: 'alice@example.com', name: 'Alice', passwordHash },
  });

  const bob = await prisma.user.upsert({
    where: { email: 'bob@example.com' },
    update: {},
    create: { email: 'bob@example.com', name: 'Bob', passwordHash },
  });

  const board = await prisma.board.create({
    data: {
      title: 'Product Roadmap',
      ownerId: alice.id,
      members: { create: [{ userId: bob.id, role: 'EDITOR' }] },
      lists: {
        create: [
          {
            title: 'To Do',
            position: 1024,
            cards: {
              create: [
                { title: 'Design database schema', position: 1024 },
                { title: 'Set up CI pipeline', position: 2048 },
              ],
            },
          },
          {
            title: 'In Progress',
            position: 2048,
            cards: {
              create: [{ title: 'Build auth flow', position: 1024, assignedTo: bob.id }],
            },
          },
          { title: 'Done', position: 3072 },
        ],
      },
    },
  });

  console.log('Seed complete.');
  console.log('  Users: alice@example.com / bob@example.com (password: password123)');
  console.log(`  Board: ${board.title} (${board.id})`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
