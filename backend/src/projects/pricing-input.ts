import { BadRequestException } from '@nestjs/common';

/** Регіон для ставок майстрів і чи рахувати роботу. */
export interface Pricing {
  region: string;
  labor: boolean;
}

export const REGIONS = ['kyiv', 'lviv', 'odesa', 'dnipro', 'kharkiv', 'city', 'town'];

export function parsePricing(body: unknown): Pricing {
  if (typeof body !== 'object' || body === null || Array.isArray(body))
    throw new BadRequestException('Очікується об’єкт налаштувань цін');
  const b = body as Record<string, unknown>;
  const extra = Object.keys(b).find((k) => k !== 'region' && k !== 'labor');
  if (extra) throw new BadRequestException(`Зайве поле: ${extra}`);
  if (typeof b.region !== 'string' || !REGIONS.includes(b.region))
    throw new BadRequestException('Невідомий регіон');
  if (typeof b.labor !== 'boolean')
    throw new BadRequestException('labor має бути true або false');
  return { region: b.region, labor: b.labor };
}
