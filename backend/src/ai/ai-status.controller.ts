import { Controller, Get, Inject, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard.js';
import { GeminiClient } from './gemini.client.js';

/** Чи можна ставити запитання AI. Сам ключ не повертається. */
@Controller('ai')
@UseGuards(AuthGuard)
export class AiStatusController {
  constructor(@Inject(GeminiClient) private readonly gemini: GeminiClient) {}

  @Get('status')
  status() {
    return { configured: this.gemini.isConfigured() };
  }
}
