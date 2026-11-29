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

async function seedDefaultPlans() {
  const defaultPlans = [
    {
      name: 'Starter',
      code: 'STARTER',
      description: 'Essential project tracking and collaboration for small teams.',
      priceMonthly: 999,
      priceYearly: 9990,
      currency: 'INR',
      trialDays: 14,
      isPublic: true,
      status: 'ACTIVE',
      limits: [
        { code: 'MAX_USERS', name: 'Maximum Users', type: 'COUNT', limitValue: 10 },
        { code: 'MAX_PROJECTS', name: 'Maximum Projects', type: 'COUNT', limitValue: 5 },
        { code: 'MAX_STORAGE_MB', name: 'Storage Limit (MB)', type: 'STORAGE_BYTES', limitValue: 2048 },
      ],
    },
    {
      name: 'Pro',
      code: 'PRO',
      description: 'Full 10-stage lifecycle, QA toolkit, client portal, and real-time chat.',
      priceMonthly: 2999,
      priceYearly: 29990,
      currency: 'INR',
      trialDays: 14,
      isPublic: true,
      status: 'ACTIVE',
      limits: [
        { code: 'MAX_USERS', name: 'Maximum Users', type: 'COUNT', limitValue: 50 },
        { code: 'MAX_PROJECTS', name: 'Maximum Projects', type: 'COUNT', limitValue: 25 },
        { code: 'MAX_STORAGE_MB', name: 'Storage Limit (MB)', type: 'STORAGE_BYTES', limitValue: 20480 },
      ],
    },
    {
      name: 'Enterprise',
      code: 'ENTERPRISE',
      description: 'High-scale workspaces, custom integrations, webhooks, and priority SLA.',
      priceMonthly: 7999,
      priceYearly: 79990,
      currency: 'INR',
      trialDays: 14,
      isPublic: true,
      status: 'ACTIVE',
      limits: [
        { code: 'MAX_USERS', name: 'Maximum Users', type: 'COUNT', limitValue: 500 },
        { code: 'MAX_PROJECTS', name: 'Maximum Projects', type: 'COUNT', limitValue: 250 },
        { code: 'MAX_STORAGE_MB', name: 'Storage Limit (MB)', type: 'STORAGE_BYTES', limitValue: 102400 },
      ],
    },
  ];

  for (const p of defaultPlans) {
    const existing = await prisma.plan.findUnique({ where: { code: p.code } });
    if (existing) continue;
    await prisma.plan.create({
      data: {
        name: p.name,
        code: p.code,
        description: p.description,
        priceMonthly: p.priceMonthly,
        priceYearly: p.priceYearly,
        currency: p.currency,
        trialDays: p.trialDays,
        isPublic: p.isPublic,
        status: p.status,
        limits: { create: p.limits },
      },
    });
    console.log(`✅ Seeded default plan: ${p.name} (${p.code})`);
  }
}

/**
 * Main seed function
 */
async function main() {
  try {
    await seedSuperAdmin();
    await seedDefaultPlans();
  } catch (error) {
    console.error('\n❌ Seed failed:');
    console.error(error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
