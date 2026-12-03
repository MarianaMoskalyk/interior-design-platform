import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';
import { CATALOG_ITEMS, MATERIALS } from './seed-data';

// Повторний запуск безпечний: наявні рядки не змінюються, тож правки
// адміністратора й збережені проєкти лишаються.
async function main() {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });
  try {
    await prisma.catalogItem.createMany({
      data: CATALOG_ITEMS,
      skipDuplicates: true,
    });
    await prisma.material.createMany({ data: MATERIALS, skipDuplicates: true });
    const items = await prisma.catalogItem.count();
    const materials = await prisma.material.count();
    console.log(`У базі: об'єктів ${items}, матеріалів ${materials}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
