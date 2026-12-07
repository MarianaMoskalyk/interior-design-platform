import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CommentInput } from './comment-input.js';

/** Більше коментарів до одного проєкту не приймаємо: захист від спаму. */
export const MAX_COMMENTS = 200;

const select = {
  id: true,
  author: true,
  text: true,
  room_id: true,
  resolved: true,
  created_at: true,
} as const;

const roomIds = (scene: unknown) => {
  const rooms = (scene as { rooms?: unknown } | null)?.rooms;
  return Array.isArray(rooms)
    ? rooms.map((r) => (r as { id?: unknown } | null)?.id)
    : [];
};

@Injectable()
export class CommentsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  private async shared(share_token: string) {
    const row = await this.prisma.project.findFirst({
      where: { share_token, is_shared: true },
      select: { id: true, scene_data: true },
    });
    if (!row) throw new NotFoundException('Посилання не працює');
    return row;
  }

  private async own(user_id: string, id: string) {
    const row = await this.prisma.project.findFirst({
      where: { id, user_id },
      select: { id: true },
    });
    if (!row) throw new NotFoundException('Проєкт не знайдено');
    return row;
  }

  private list(project_id: string) {
    return this.prisma.comment.findMany({
      where: { project_id },
      select,
      orderBy: { created_at: 'asc' },
    });
  }

  async listShared(share_token: string) {
    return this.list((await this.shared(share_token)).id);
  }

  async addShared(share_token: string, input: CommentInput) {
    const project = await this.shared(share_token);
    if (input.room_id && !roomIds(project.scene_data).includes(input.room_id))
      throw new BadRequestException('Такої кімнати в проєкті немає');
    const count = await this.prisma.comment.count({
      where: { project_id: project.id },
    });
    if (count >= MAX_COMMENTS)
      throw new BadRequestException(
        'Коментарів забагато: попросіть власника видалити старі',
      );
    return this.prisma.comment.create({
      data: { ...input, project_id: project.id },
      select,
    });
  }

  async listOwn(user_id: string, id: string) {
    return this.list((await this.own(user_id, id)).id);
  }

  async setResolved(
    user_id: string,
    id: string,
    comment_id: string,
    resolved: boolean,
  ) {
    await this.own(user_id, id);
    const { count } = await this.prisma.comment.updateMany({
      where: { id: comment_id, project_id: id },
      data: { resolved },
    });
    if (!count) throw new NotFoundException('Коментар не знайдено');
    return this.prisma.comment.findUniqueOrThrow({
      where: { id: comment_id },
      select,
    });
  }

  async remove(user_id: string, id: string, comment_id: string) {
    await this.own(user_id, id);
    const { count } = await this.prisma.comment.deleteMany({
      where: { id: comment_id, project_id: id },
    });
    if (!count) throw new NotFoundException('Коментар не знайдено');
  }
}
