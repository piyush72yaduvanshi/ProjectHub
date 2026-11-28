import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/utils/password.js';
import 'dotenv/config';

const prisma = new PrismaClient();

/**
 * Seed the first Super Admin account
 */
async function seedSuperAdmin() {
  console.log('🌱 Seeding Super Admin...\n');

  // Get credentials from environment
  const name = process.env.PLATFORM_ADMIN_NAME || 'Platform Super Admin';
  const email = process.env.PLATFORM_ADMIN_EMAIL || 'admin@projecthub.com';
  const password = process.env.PLATFORM_ADMIN_PASSWORD;

  // Validate required environment variables
  if (!password) {
    console.error('❌ Error: PLATFORM_ADMIN_PASSWORD environment variable is required');
    console.error('   Set it in your .env file or provide it when running the seed');
    process.exit(1);
  }

  if (password.length < 8) {
    console.error('❌ Error: PLATFORM_ADMIN_PASSWORD must be at least 8 characters');
    process.exit(1);
  }

  // Check if Super Admin already exists
  const existingAdmin = await prisma.platformAdmin.findUnique({
    where: { email },
    select: { id: true, email: true, name: true, role: true },
  });

  if (existingAdmin) {
    console.log('ℹ️  Super Admin already exists:');
    console.log(`   Name: ${existingAdmin.name}`);
    console.log(`   Email: ${existingAdmin.email}`);
    console.log(`   Role: ${existingAdmin.role}\n`);
    console.log('✅ Seed completed (no changes made)\n');
    return;
  }

  // Hash password
  console.log('🔐 Hashing password...');
  const passwordHash = await hashPassword(password);

  // Create Super Admin
  console.log('👤 Creating Super Admin account...');
  const admin = await prisma.platformAdmin.create({
    data: {
      name,
      email,
      passwordHash,
      role: 'SUPER_ADMIN',
      isActive: true,
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
  });

  console.log('\n✅ Super Admin created successfully!');
  console.log(`   ID: ${admin.id}`);
  console.log(`   Name: ${admin.name}`);
  console.log(`   Email: ${admin.email}`);
  console.log(`   Role: ${admin.role}`);
  console.log(`   Active: ${admin.isActive}`);
  console.log(`   Created: ${admin.createdAt.toISOString()}\n`);
}

/**
 * Main seed function
 */
async function main() {
  try {
    await seedSuperAdmin();
  } catch (error) {
    console.error('\n❌ Seed failed:');
    console.error(error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
