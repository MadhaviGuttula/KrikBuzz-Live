/**
 * Database seed script.
 * Creates an admin user and ensures the demo match exists.
 * Run with: npm run db:seed
 */
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // Admin user
  const adminHash = await bcrypt.hash('admin1234', 12);
  const admin = await prisma.user.upsert({
    where: { email: 'admin@krikbuzz.live' },
    update: {},
    create: {
      email: 'admin@krikbuzz.live',
      name: 'KrikBuzz Admin',
      passwordHash: adminHash,
      role: 'admin',
    },
  });
  console.log(`  ✓ Admin user: ${admin.email} (password: admin1234)`);

  // Fan user
  const fanHash = await bcrypt.hash('fan12345', 12);
  const fan = await prisma.user.upsert({
    where: { email: 'fan@krikbuzz.live' },
    update: {},
    create: {
      email: 'fan@krikbuzz.live',
      name: 'Cricket Fan',
      passwordHash: fanHash,
      role: 'fan',
    },
  });
  console.log(`  ✓ Fan user: ${fan.email} (password: fan12345)`);

  // Teams
  const teamA = await prisma.team.upsert({
    where: { name: 'Mumbai Mavericks' },
    update: {},
    create: { name: 'Mumbai Mavericks', shortName: 'MM', color: '#1e3a5f' },
  });

  const teamB = await prisma.team.upsert({
    where: { name: 'Delhi Dragons' },
    update: {},
    create: { name: 'Delhi Dragons', shortName: 'DD', color: '#7c3238' },
  });

  console.log(`  ✓ Teams: ${teamA.name}, ${teamB.name}`);

  // Demo match (simulator will create this automatically, but seed it too)
  const existing = await prisma.match.findUnique({ where: { slug: 'demo' } });
  if (!existing) {
    await prisma.match.create({
      data: {
        slug: 'demo',
        title: 'Mumbai Mavericks vs Delhi Dragons — Live Demo',
        status: 'live',
        format: 'T20',
        totalOvers: 20,
        venue: 'KrikBuzz Stadium, Mumbai',
        homeTeamId: teamA.id,
        awayTeamId: teamB.id,
        currentInnings: 1,
        startedAt: new Date(),
      },
    });
    console.log('  ✓ Demo match created');
  } else {
    console.log('  ✓ Demo match already exists');
  }

  console.log('\n✅ Seed complete!\n');
  console.log('  Admin login: admin@krikbuzz.live / admin1234');
  console.log('  Fan login:   fan@krikbuzz.live  / fan12345');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
