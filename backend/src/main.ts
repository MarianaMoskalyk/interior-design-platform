import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { configureApp } from './configure-app.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
  });
  configureApp(app);
  // Поки немає входу, сервер доступний лише з цього комп'ютера.
  await app.listen(process.env.PORT ?? 3000, '127.0.0.1');
}

bootstrap().catch((e) => {
  console.error(e);
  process.exit(1);
});
