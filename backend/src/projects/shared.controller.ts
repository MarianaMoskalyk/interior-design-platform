import {
  Body,
  Controller,
  Get,
  Header,
  Inject,
  Param,
  Post,
} from '@nestjs/common';
import { ProjectsService } from './projects.service.js';
import { CommentsService } from './comments.service.js';
import { parseComment } from './comment-input.js';

/** Перегляд за посиланням: вхід не потрібен. */
@Controller('shared')
export class SharedController {
  constructor(
    @Inject(ProjectsService) private readonly projects: ProjectsService,
    @Inject(CommentsService) private readonly comments: CommentsService,
  ) {}

  @Get(':token')
  @Header('Cache-Control', 'no-store')
  get(@Param('token') token: string) {
    return this.projects.getShared(token);
  }

  @Get(':token/comments')
  @Header('Cache-Control', 'no-store')
  listComments(@Param('token') token: string) {
    return this.comments.listShared(token);
  }

  /** Залишити коментар може кожен, хто має посилання. */
  @Post(':token/comments')
  addComment(@Param('token') token: string, @Body() body: unknown) {
    return this.comments.addShared(token, parseComment(body));
  }
}
