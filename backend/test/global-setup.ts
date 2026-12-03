import 'dotenv/config';
import { execSync } from 'node:child_process';

// Тести працюють лише з окремою базою, щоб не зачепити збережені проєкти.
export default function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url || !/\/roomplan_test(\?|$)/.test(url))
    throw new Error('TEST_DATABASE_URL має вказувати на базу roomplan_test');
  process.env.DATABASE_URL = url;
  process.env.JWT_SECRET = 'секрет лише для тестів, не для роботи';
  // Створює базу, якщо її немає, і застосовує міграції.
  execSync('npx prisma migrate deploy', { stdio: 'pipe', env: process.env });
  execSync('npx tsx prisma/seed.ts', { stdio: 'pipe', env: process.env });
}
