import { Controller, Get, Inject } from '@nestjs/common';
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
