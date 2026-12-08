import {
  Controller,
  Get,
  Header,
  Inject,
  NotFoundException,
  Param,
  StreamableFile,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Controller()
export class CatalogController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Get('catalog-items')
  async items() {
    const rows = await this.prisma.catalogItem.findMany({
      orderBy: [{ created_at: 'asc' }, { name: 'asc' }],
    });
    return rows.map((r) => ({
      ...r,
      width: Number(r.width),
      depth: Number(r.depth),
      height: Number(r.height),
    }));
  }

  /** Файл моделі не змінюється: id нової версії інший, тож кешуємо назавжди. */
  @Get('models/:id')
  @Header('Content-Type', 'model/gltf-binary')
  @Header('Cache-Control', 'public, max-age=31536000, immutable')
  async model(@Param('id') id: string) {
    const row = await this.prisma.catalogModel.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Модель не знайдено');
    return new StreamableFile(Buffer.from(row.data));
  }

  @Get('materials')
  async materials() {
    const rows = await this.prisma.material.findMany({
      orderBy: [{ created_at: 'asc' }, { name: 'asc' }],
    });
    return rows.map((r) => ({
      ...r,
      coverage_per_unit: Number(r.coverage_per_unit),
      price_per_unit:
        r.price_per_unit === null ? null : Number(r.price_per_unit),
    }));
  }
}
