import type { NestExpressApplication } from '@nestjs/platform-express';
import { AllErrorsFilter } from './prisma/all-errors.filter.js';

/** Спільні налаштування для сервера й тестів. */
export function configureApp(app: NestExpressApplication) {
  app.setGlobalPrefix('api');
  app.useBodyParser('json', { limit: '1mb' });
  app.useGlobalFilters(new AllErrorsFilter());
  app.enableShutdownHooks();
}
