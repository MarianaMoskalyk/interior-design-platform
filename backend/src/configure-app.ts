import type { NestExpressApplication } from '@nestjs/platform-express';
import { AllErrorsFilter } from './prisma/all-errors.filter.js';

/** Спільні налаштування для сервера й тестів. */
export function configureApp(app: NestExpressApplication) {
  app.setGlobalPrefix('api');
  // Підкладки планів — зображення до 1 МБ на кожен поверх.
  app.useBodyParser('json', { limit: '10mb' });
  app.useGlobalFilters(new AllErrorsFilter());
  app.enableShutdownHooks();
}
