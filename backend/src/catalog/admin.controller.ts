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
import {
  UPLOADED,
  isOpeningCategory,
  parseCatalogItem,
  parseMaterial,
  parseModelFile,
} from './catalog-input.js';

/** Модель, яку ще не прив’язали до предмета, живе годину: поки відкрита форма. */
const ORPHAN_MS = 60 * 60 * 1000;

const codeOf = (e: unknown) => (e as { code?: string }).code;

@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  /** Модель приходить окремо, бо форма предмета ще не збережена. */
  @Post('models')
  async uploadModel(@Body() body: unknown) {
    const data = parseModelFile(body);
    const { id } = await this.prisma.catalogModel.create({
      data: { data: new Uint8Array(data) },
      select: { id: true },
    });
    await this.dropOrphans();
    return { model_url: `model://${id}` };
  }

  private async checkModel(model_url: string | null) {
    const id = model_url && UPLOADED.exec(model_url)?.[1];
    if (!id) return;
    const found = await this.prisma.catalogModel.count({ where: { id } });
    if (!found) throw new BadRequestException('Модель не знайдено: завантажте її ще раз');
  }

  /** Прибирає моделі, яких не має жоден предмет каталогу. */
  private async dropOrphans() {
    const used = await this.prisma.catalogItem.findMany({
      where: { model_url: { startsWith: 'model://' } },
      select: { model_url: true },
    });
    const keep = used.map((u) => UPLOADED.exec(u.model_url ?? '')?.[1] ?? '');
    await this.prisma.catalogModel.deleteMany({
      where: {
        id: { notIn: keep },
        created_at: { lt: new Date(Date.now() - ORPHAN_MS) },
      },
    });
  }

  @Post('catalog-items')
  async createItem(@Body() body: unknown) {
    const data = parseCatalogItem(body);
    await this.checkModel(data.model_url);
    const { id } = await this.prisma.catalogItem.create({ data });
    return { id };
  }

  @Put('catalog-items/:id')
  async updateItem(@Param('id') id: string, @Body() body: unknown) {
    const data = parseCatalogItem(body);
    await this.checkModel(data.model_url);
    const old = await this.prisma.catalogItem.findUnique({ where: { id } });
    if (!old) throw new NotFoundException('Об’єкт не знайдено');
    // Меблі не можуть стати дверима: у проєктах це різні речі.
    if (
      data.category !== old.category &&
      (isOpeningCategory(data.category) || isOpeningCategory(old.category))
    )
      throw new BadRequestException('Цю категорію змінити не можна');
    await this.prisma.catalogItem.update({ where: { id }, data });
    await this.dropOrphans();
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
    await this.dropOrphans();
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
