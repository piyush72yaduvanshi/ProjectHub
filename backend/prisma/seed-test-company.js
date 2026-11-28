import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding test company...\n');

  // Check if test company already exists
  const existing = await prisma.company.findFirst({
    where: { slug: 'acme-corp' },
  });

  if (existing) {
    console.log('ℹ️  Test company already exists');
    console.log(`   ID: ${existing.id}`);
    console.log(`   Name: ${existing.name}\n`);
    
    // Update with counts
    const withCounts = await prisma.company.findUnique({
      where: { id: existing.id },
      include: {
        _count: {
          select: {
            users: true,
            projects: true,
            subscriptions: true,
          },
        },
      },
    });
    
    console.log(`   Users: ${withCounts._count.users}`);
    console.log(`   Projects: ${withCounts._count.projects}`);
    console.log(`   Subscriptions: ${withCounts._count.subscriptions}\n`);
    return;
  }

  // Create test company
  const company = await prisma.company.create({
    data: {
      name: 'Acme Corporation',
      slug: 'acme-corp',
      legalName: 'Acme Corporation Ltd.',
      email: 'contact@acme-corp.com',
      phone: '+1-555-0123',
      website: 'https://acme-corp.com',
      address: '123 Business Street',
      city: 'San Francisco',
      state: 'California',
      country: 'United States',
      pincode: '94102',
      status: 'ACTIVE',
      timezone: 'America/Los_Angeles',
      currency: 'USD',
      onboardingCompleted: true,
    },
  });

  console.log('✅ Test company created successfully!');
  console.log(`   ID: ${company.id}`);
  console.log(`   Name: ${company.name}`);
  console.log(`   Email: ${company.email}`);
  console.log(`   Status: ${company.status}\n`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
