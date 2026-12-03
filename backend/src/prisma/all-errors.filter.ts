import { ArgumentsHost, Catch, HttpException, Logger } from '@nestjs/common';
import type { ExceptionFilter } from '@nestjs/common';
import type { Response } from 'express';

// Коди Prisma та Node, які означають, що база не відповідає.
const OFFLINE = /^(P1001|P1002|P1008|P1017|P2024|ECONNREFUSED|ETIMEDOUT)$/;

/** Клієнт бачить зрозумілий текст, а подробиці лишаються в журналі сервера. */
@Catch()
export class AllErrorsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Errors');

  catch(error: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    if (error instanceof HttpException) {
      const body = error.getResponse();
      res
        .status(error.getStatus())
        .json(typeof body === 'string' ? { message: body } : body);
      return;
    }
    // Помилки розбору тіла запиту від Express (зламаний JSON, завеликий розмір).
    const status = (error as { status?: unknown }).status;
    if (typeof status === 'number' && status >= 400 && status < 500) {
      res.status(status).json({
        message:
          status === 413 ? 'Проєкт завеликий' : 'Неправильний формат запиту',
      });
      return;
    }
    this.logger.error(error instanceof Error ? error.stack : error);
    const code = String((error as { code?: unknown }).code ?? '');
    const offline =
      OFFLINE.test(code) || /Can't reach database|timeout/i.test(String(error));
    res.status(offline ? 503 : 500).json({
      message: offline ? 'База даних недоступна' : 'Помилка сервера',
    });
  }
}
