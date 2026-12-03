import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard, UserId } from '../auth/auth.guard.js';
import { AdviceService } from './advice.service.js';

@Controller('projects/:id/ai-advice')
@UseGuards(AuthGuard)
export class AdviceController {
  constructor(@Inject(AdviceService) private readonly advice: AdviceService) {}

  @Get()
  list(@UserId() userId: string, @Param('id') id: string) {
    return this.advice.list(userId, id);
  }

  @Post()
  ask(
    @UserId() userId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.advice.ask(userId, id, body);
  }
}
