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
import { parseProjectInput, parseProjectName, parseShare } from './project-input.js';
import { ProjectsService } from './projects.service.js';
import { parseShopping } from './shopping-input.js';
import { parseStages } from './stages-input.js';
import { parsePricing } from './pricing-input.js';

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

  @Put(':id/shopping')
  saveShopping(
    @UserId() userId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.projects.saveShopping(userId, id, parseShopping(body));
  }

  @Put(':id/stages')
  saveStages(
    @UserId() userId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.projects.saveStages(userId, id, parseStages(body));
  }

  @Put(':id/pricing')
  savePricing(
    @UserId() userId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.projects.savePricing(userId, id, parsePricing(body));
  }

  @Get(':id/share')
  share(@UserId() userId: string, @Param('id') id: string) {
    return this.projects.getShare(userId, id);
  }

  @Put(':id/share')
  setShare(
    @UserId() userId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.projects.setShare(userId, id, parseShare(body));
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@UserId() userId: string, @Param('id') id: string) {
    await this.projects.remove(userId, id);
  }
}
