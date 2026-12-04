import {
  BadRequestException,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { upgradeScene } from '../projects/scene-upgrade.js';
import { SYSTEM, describeRoom } from './advice-context.js';
import { GeminiClient } from './gemini.client.js';

const PROMPT_MAX = 1000;
const PER_MINUTE = 10;
const HISTORY = 20;

const select = {
  id: true,
  prompt: true,
  response: true,
  created_at: true,
} as const;

@Injectable()
export class AdviceService {
  private readonly recent = new Map<string, number[]>();

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(GeminiClient) private readonly gemini: GeminiClient,
  ) {}

  async list(user_id: string, project_id: string) {
    await this.project(user_id, project_id);
    const rows = await this.prisma.aiAdvice.findMany({
      where: { project_id },
      orderBy: { created_at: 'desc' },
      take: HISTORY,
      select,
    });
    return rows.reverse();
  }

  async ask(user_id: string, project_id: string, body: unknown) {
    const raw = (body as { prompt?: unknown } | null | undefined)?.prompt;
    const prompt =
      typeof raw === 'string' ? raw.replaceAll('\0', '').trim() : '';
    if (!prompt) throw new BadRequestException('Напишіть запитання');
    if (prompt.length > PROMPT_MAX)
      throw new BadRequestException(
        `Запитання: не більше ${PROMPT_MAX} символів`,
      );

    const project = await this.project(user_id, project_id);
    this.limit(user_id);
    const room = describeRoom({
      scene_data: upgradeScene(project.scene_data, {
        length: Number(project.room_length),
        width: Number(project.room_width),
        height: Number(project.room_height),
      }),
      materials: project.materials.map((m) => {
        const price = m.custom_price ?? m.material.price_per_unit;
        return {
          room_id: m.room_id,
          surface_type: m.surface_type,
          name: m.material.name,
          unit: m.material.unit,
          price: price === null ? null : Number(price),
        };
      }),
    });
    const response = await this.gemini.ask(
      SYSTEM,
      `Опис кімнати:\n${room}\n\nЗапитання користувача:\n${prompt}`,
    );
    return this.prisma.aiAdvice.create({
      data: { project_id, prompt, response },
      select,
    });
  }

  private async project(user_id: string, id: string) {
    const project = await this.prisma.project.findFirst({
      where: { id, user_id },
      include: { materials: { include: { material: true } } },
    });
    if (!project) throw new NotFoundException('Проєкт не знайдено');
    return project;
  }

  private limit(user_id: string) {
    const now = Date.now();
    const times = (this.recent.get(user_id) ?? []).filter(
      (t) => now - t < 60_000,
    );
    if (times.length >= PER_MINUTE)
      throw new HttpException(
        'Забагато запитань поспіль. Зачекайте хвилину',
        429,
      );
    this.recent.set(user_id, [...times, now]);
  }
}
