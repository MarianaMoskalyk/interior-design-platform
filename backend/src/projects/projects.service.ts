import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ProjectInput } from './project-input.js';
import type { Shopping } from './shopping-input.js';
import type { StageProgress } from './stages-input.js';
import type { Pricing } from './pricing-input.js';
import { upgradeScene } from './scene-upgrade.js';

const include = { materials: true } as const;
type Row = Prisma.ProjectGetPayload<{ include: typeof include }>;

const toDto = (p: Row) => ({
  id: p.id,
  name: p.name,
  description: p.description,
  room_length: Number(p.room_length),
  room_width: Number(p.room_width),
  room_height: Number(p.room_height),
  scene_data: upgradeScene(p.scene_data, {
    length: Number(p.room_length),
    width: Number(p.room_width),
    height: Number(p.room_height),
  }),
  materials: p.materials.map((m) => ({
    room_id: m.room_id,
    surface_type: m.surface_type,
    material_id: m.material_id,
    custom_price: m.custom_price === null ? null : Number(m.custom_price),
  })),
  shopping: (p.shopping ?? null) as Shopping | null,
  stages: (p.stages ?? null) as StageProgress | null,
  pricing: (p.pricing ?? null) as Pricing | null,
  updated_at: p.updated_at,
});

/** Без підкладок: для списку й публічного посилання план квартири зайвий. */
function withoutUnderlays<T extends { scene_data: unknown }>(dto: T): T {
  const { underlays: _u, ...scene } = dto.scene_data as Record<string, unknown>;
  return { ...dto, scene_data: scene };
}

@Injectable()
export class ProjectsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  // Сцена й матеріали потрібні сторінці проєктів для зображення та вартості.
  async list(user_id: string) {
    const rows = await this.prisma.project.findMany({
      where: { user_id },
      orderBy: { updated_at: 'desc' },
      include,
    });
    // Підкладки важать по мегабайту, а списку проєктів вони не потрібні.
    return rows.map((row) => withoutUnderlays(toDto(row)));
  }

  // Чужий проєкт для користувача виглядає так само, як неіснуючий.
  async get(user_id: string, id: string) {
    const row = await this.prisma.project.findFirst({
      where: { id, user_id },
      include,
    });
    if (!row) throw new NotFoundException('Проєкт не знайдено');
    return toDto(row);
  }

  async create(user_id: string, { materials, ...data }: ProjectInput) {
    await this.checkMaterials(materials);
    const row = await this.prisma.project.create({
      data: { ...data, user_id, materials: { create: materials } },
      include,
    });
    return toDto(row);
  }

  async save(user_id: string, id: string, { materials, ...data }: ProjectInput) {
    await this.checkMaterials(materials);
    // Усе в одній транзакції: або збережеться повністю, або ніяк.
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.project.updateMany({
        where: { id, user_id },
        data,
      });
      if (!count) throw new NotFoundException('Проєкт не знайдено');
      await tx.projectMaterial.deleteMany({ where: { project_id: id } });
      await tx.projectMaterial.createMany({
        data: materials.map((m) => ({ ...m, project_id: id })),
      });
      const row = await tx.project.findUniqueOrThrow({ where: { id } });
      return { id: row.id, updated_at: row.updated_at };
    });
  }

  async rename(user_id: string, id: string, name: string) {
    const { count } = await this.prisma.project.updateMany({
      where: { id, user_id },
      data: { name },
    });
    if (!count) throw new NotFoundException('Проєкт не знайдено');
    return this.get(user_id, id);
  }

  async duplicate(user_id: string, id: string) {
    const source = await this.prisma.project.findFirst({
      where: { id, user_id },
      include,
    });
    if (!source) throw new NotFoundException('Проєкт не знайдено');
    const suffix = ' (копія)';
    const row = await this.prisma.project.create({
      data: {
        user_id,
        name: source.name.slice(0, 100 - suffix.length) + suffix,
        description: source.description,
        room_length: source.room_length,
        room_width: source.room_width,
        room_height: source.room_height,
        scene_data: source.scene_data as Prisma.InputJsonValue,
        ...(source.shopping !== null && {
          shopping: source.shopping as Prisma.InputJsonValue,
        }),
        ...(source.stages !== null && {
          stages: source.stages as Prisma.InputJsonValue,
        }),
        ...(source.pricing !== null && {
          pricing: source.pricing as Prisma.InputJsonValue,
        }),
        materials: {
          create: source.materials.map((m) => ({
            material_id: m.material_id,
            room_id: m.room_id,
            surface_type: m.surface_type,
            custom_price: m.custom_price,
          })),
        },
      },
      include,
    });
    return toDto(row);
  }

  /** Покупки не змінюють сам проєкт, тож дату зміни лишаємо як була. */
  saveShopping(user_id: string, id: string, shopping: Shopping) {
    return this.saveExtra(user_id, id, { shopping }).then(() => shopping);
  }

  /** Етапи — так само окремо від сцени. */
  saveStages(user_id: string, id: string, stages: StageProgress) {
    return this.saveExtra(user_id, id, { stages }).then(() => stages);
  }

  savePricing(user_id: string, id: string, pricing: Pricing) {
    return this.saveExtra(user_id, id, { pricing }).then(() => pricing);
  }

  private async saveExtra(
    user_id: string,
    id: string,
    data: { shopping?: Shopping; stages?: StageProgress; pricing?: Pricing },
  ) {
    const row = await this.prisma.project.findFirst({
      where: { id, user_id },
      select: { updated_at: true },
    });
    if (!row) throw new NotFoundException('Проєкт не знайдено');
    await this.prisma.project.update({
      where: { id },
      data: { ...(data as Prisma.ProjectUpdateInput), updated_at: row.updated_at },
    });
  }

  async getShare(user_id: string, id: string) {
    const row = await this.prisma.project.findFirst({
      where: { id, user_id },
      select: { is_shared: true, share_token: true },
    });
    if (!row) throw new NotFoundException('Проєкт не знайдено');
    return { share_token: row.is_shared ? row.share_token : null };
  }

  /** Після вимкнення старе посилання більше ніколи не запрацює. */
  async setShare(user_id: string, id: string, on: boolean) {
    const where = { id, user_id };
    const row = await this.prisma.project.findFirst({ where });
    if (!row) throw new NotFoundException('Проєкт не знайдено');
    if (row.is_shared !== on || (on && !row.share_token))
      await this.prisma.project.updateMany({
        // Якщо хтось встиг увімкнути раніше, його посилання не замінюємо.
        where: { ...where, is_shared: row.is_shared, share_token: row.share_token },
        data: {
          is_shared: on,
          share_token: on ? randomBytes(24).toString('base64url') : null,
          updated_at: row.updated_at, // сам проєкт не змінився
        },
      });
    return this.getShare(user_id, id);
  }

  /** Лише те, що потрібно для перегляду: без id, власника й опису. */
  async getShared(share_token: string) {
    const row = await this.prisma.project.findFirst({
      where: { share_token, is_shared: true },
      include,
    });
    if (!row) throw new NotFoundException('Посилання не працює');
    // Покупки й бюджет — особисті, за посиланням їх не показуємо.
    const { id: _id, description: _description, shopping: _s, stages: _st, pricing: _p, ...view } = withoutUnderlays(toDto(row));
    return view;
  }

  async remove(user_id: string, id: string) {
    const { count } = await this.prisma.project.deleteMany({
      where: { id, user_id },
    });
    if (!count) throw new NotFoundException('Проєкт не знайдено');
  }

  private async checkMaterials(materials: ProjectInput['materials']) {
    const known = await this.prisma.material.findMany({
      where: { id: { in: materials.map((m) => m.material_id) } },
      select: { id: true, surface_type: true },
    });
    for (const m of materials) {
      const found = known.find((k) => k.id === m.material_id);
      if (!found)
        throw new BadRequestException('Матеріалу немає в каталозі');
      if (found.surface_type !== m.surface_type)
        throw new BadRequestException('Матеріал не для цієї поверхні');
    }
  }
}
