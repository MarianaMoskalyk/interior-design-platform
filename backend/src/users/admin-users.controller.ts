import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AdminGuard, UserId } from '../auth/auth.guard.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { parseQuery, parseUserPatch } from './users-input.js';

const LIMIT = 200;
const select = {
  id: true,
  name: true,
  email: true,
  role: true,
  blocked: true,
  created_at: true,
  _count: { select: { projects: true } },
} as const;

type Row = {
  _count: { projects: number };
} & Record<string, unknown>;
const view = ({ _count, ...user }: Row) => ({
  ...user,
  projects: _count.projects,
});

/** Адміністратор керує акаунтами; свій акаунт він тут змінити не може. */
@Controller('admin/users')
@UseGuards(AdminGuard)
export class AdminUsersController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  /** Пошук за іменем або поштою, нові акаунти першими. */
  @Get()
  async list(@Query('q') q: unknown) {
    const text = parseQuery(q);
    const rows = await this.prisma.user.findMany({
      where: text
        ? {
            OR: [
              { name: { contains: text, mode: 'insensitive' } },
              { email: { contains: text, mode: 'insensitive' } },
            ],
          }
        : undefined,
      orderBy: { created_at: 'desc' },
      take: LIMIT,
      select,
    });
    return rows.map(view);
  }

  @Patch(':id')
  async update(
    @UserId() me: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const data = parseUserPatch(body);
    // Інакше адміністратор може зачинити двері перед собою.
    if (id === me) throw new BadRequestException('Свій акаунт змінити тут не можна');
    const { count } = await this.prisma.user.updateMany({ where: { id }, data });
    if (!count) throw new NotFoundException('Користувача не знайдено');
    return view(
      await this.prisma.user.findUniqueOrThrow({ where: { id }, select }),
    );
  }

  /** Разом з акаунтом база видаляє його проєкти. */
  @Delete(':id')
  @HttpCode(204)
  async remove(@UserId() me: string, @Param('id') id: string) {
    if (id === me) throw new BadRequestException('Свій акаунт видаліть у налаштуваннях');
    const { count } = await this.prisma.user.deleteMany({ where: { id } });
    if (!count) throw new NotFoundException('Користувача не знайдено');
  }
}
