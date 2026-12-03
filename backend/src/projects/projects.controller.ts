import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard, UserId } from '../auth/auth.guard.js';
import { parseProjectInput, parseProjectName } from './project-input.js';
import { ProjectsService } from './projects.service.js';

@Controller('projects')
@UseGuards(AuthGuard)
export class ProjectsController {
  constructor(
    @Inject(ProjectsService) private readonly projects: ProjectsService,
  ) {}

  @Get()
  list(@UserId() userId: string) {
    return this.projects.list(userId);
  }

  @Get(':id')
  get(@UserId() userId: string, @Param('id') id: string) {
    return this.projects.get(userId, id);
  }

  @Post()
  create(@UserId() userId: string, @Body() body: unknown) {
    return this.projects.create(userId, parseProjectInput(body));
  }

  @Put(':id')
  save(
    @UserId() userId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.projects.save(userId, id, parseProjectInput(body));
  }

  @Patch(':id')
  rename(
    @UserId() userId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.projects.rename(userId, id, parseProjectName(body));
  }

  @Post(':id/duplicate')
  duplicate(@UserId() userId: string, @Param('id') id: string) {
    return this.projects.duplicate(userId, id);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@UserId() userId: string, @Param('id') id: string) {
    await this.projects.remove(userId, id);
  }
}
