import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { AdminGuard } from '../auth/auth.guard.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { parseCatalogItem, parseMaterial } from './catalog-input.js';

const codeOf = (e: unknown) => (e as { code?: string }).code;

@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Post('catalog-items')
  async createItem(@Body() body: unknown) {
    const { id } = await this.prisma.catalogItem.create({
      data: parseCatalogItem(body),
    });
    return { id };
  }

  @Put('catalog-items/:id')
  async updateItem(@Param('id') id: string, @Body() body: unknown) {
    const data = parseCatalogItem(body);
    const old = await this.prisma.catalogItem.findUnique({ where: { id } });
    if (!old) throw new NotFoundException('Об’єкт не знайдено');
    const opening = (c: string) => c === 'door' || c === 'window';
    // Меблі не можуть стати дверима: у проєктах це різні речі.
    if (
      data.category !== old.category &&
      (opening(data.category) || opening(old.category))
    )
      throw new BadRequestException('Цю категорію змінити не можна');
    await this.prisma.catalogItem.update({ where: { id }, data });
    return { id };
  }

  // Предмети, вже поставлені в проєктах, лишаються: сцена зберігає їх сама.
  @Delete('catalog-items/:id')
  @HttpCode(204)
  async removeItem(@Param('id') id: string) {
    const { count } = await this.prisma.catalogItem.deleteMany({
      where: { id },
    });
    if (!count) throw new NotFoundException('Об’єкт не знайдено');
  }

  @Post('materials')
  async createMaterial(@Body() body: unknown) {
    const { id } = await this.prisma.material.create({
      data: parseMaterial(body),
    });
    return { id };
  }

  @Put('materials/:id')
  async updateMaterial(@Param('id') id: string, @Body() body: unknown) {
    const data = parseMaterial(body);
    const old = await this.prisma.material.findUnique({ where: { id } });
    if (!old) throw new NotFoundException('Матеріал не знайдено');
    if (data.surface_type !== old.surface_type)
      throw new BadRequestException('Поверхню матеріалу змінити не можна');
    await this.prisma.material.update({ where: { id }, data });
    return { id };
  }

  @Delete('materials/:id')
  @HttpCode(204)
  async removeMaterial(@Param('id') id: string) {
    try {
      const { count } = await this.prisma.material.deleteMany({
        where: { id },
      });
      if (!count) throw new NotFoundException('Матеріал не знайдено');
    } catch (e) {
      // База не дає видалити матеріал, на який посилаються проєкти.
      if (codeOf(e) === 'P2003' || codeOf(e) === 'P2014')
        throw new ConflictException(
          'Матеріал використовується в проєктах, тому його не можна видалити',
        );
      throw e;
    }
  }
}
