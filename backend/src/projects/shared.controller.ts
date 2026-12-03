import { Controller, Get, Header, Inject, Param } from '@nestjs/common';
import { ProjectsService } from './projects.service.js';

/** Перегляд за посиланням: вхід не потрібен. */
@Controller('shared')
export class SharedController {
  constructor(
    @Inject(ProjectsService) private readonly projects: ProjectsService,
  ) {}

  @Get(':token')
  @Header('Cache-Control', 'no-store')
  get(@Param('token') token: string) {
    return this.projects.getShared(token);
  }
}
