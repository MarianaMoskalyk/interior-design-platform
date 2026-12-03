import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';

// npm run admin -- пошта@приклад.ua
async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) throw new Error('Вкажіть пошту: npm run admin -- ваша@пошта');
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });
  try {
    const { count } = await prisma.user.updateMany({
      where: { email },
      data: { role: 'admin' },
    });
    if (!count) throw new Error('Такого користувача немає. Спершу зареєструйтеся');
    console.log('Готово: користувач тепер адміністратор');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
