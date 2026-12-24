import { PrismaClient, Role } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const accounts = [
    {
      email: 'student@codesail.com',
      name: 'CodeSail Student',
      password: 'Student@123',
      role: Role.STUDENT,
      department: 'Information Technology',
    },
    {
      email: 'faculty@codesail.com',
      name: 'CodeSail Faculty',
      password: 'Faculty@123',
      role: Role.FACULTY,
      department: 'Computer Science',
    },
    {
      email: 'admin@codesail.com',
      name: 'CodeSail Admin',
      password: 'Admin@123',
      role: Role.ADMIN,
      department: 'Administration',
    },
  ];

  for (const account of accounts) {
    const passwordHash = await bcrypt.hash(account.password, 12);

    await prisma.user.upsert({
      where: { email: account.email },
      update: {
        name: account.name,
        passwordHash,
        role: account.role,
        department: account.department,
      },
      create: {
        email: account.email,
        name: account.name,
        passwordHash,
        role: account.role,
        department: account.department,
      },
    });

    console.log(`Created/updated: ${account.email}`);
  }

  console.log('All CodeSail test accounts are ready.');
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });