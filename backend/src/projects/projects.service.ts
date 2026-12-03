import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ProjectInput } from './project-input.js';

const include = { materials: true } as const;
type Row = Prisma.ProjectGetPayload<{ include: typeof include }>;

const toDto = (p: Row) => ({
  id: p.id,
  name: p.name,
  description: p.description,
  room_length: Number(p.room_length),
  room_width: Number(p.room_width),
  room_height: Number(p.room_height),
  scene_data: p.scene_data,
  materials: p.materials.map((m) => ({
    surface_type: m.surface_type,
    material_id: m.material_id,
    custom_price: m.custom_price === null ? null : Number(m.custom_price),
  })),
  updated_at: p.updated_at,
});

@Injectable()
export class ProjectsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async list(user_id: string) {
    const rows = await this.prisma.project.findMany({
      where: { user_id },
      orderBy: { updated_at: 'desc' },
      select: {
        id: true,
        name: true,
        room_length: true,
        room_width: true,
        updated_at: true,
      },
    });
    return rows.map((r) => ({
      ...r,
      room_length: Number(r.room_length),
      room_width: Number(r.room_width),
    }));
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
