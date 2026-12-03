import { describe, expect, it } from 'vitest';
import { validProject } from '../../test/fixture.js';
import { parseProjectInput } from './project-input.js';

type Draft = ReturnType<typeof validProject>;
const broken = (change: (p: any) => void) => {
  const p: Draft = validProject();
  change(p);
  return () => parseProjectInput(p);
};

describe('parseProjectInput', () => {
  it('пропускає правильний проєкт без змін', () => {
    expect(parseProjectInput(validProject())).toEqual(validProject());
  });

  it('відкидає зайві поля', () => {
    const p: any = validProject();
    p.user_id = 'хтось інший';
    p.scene_data.objects[0].extra = 1;
    expect(parseProjectInput(p)).toEqual(validProject());
  });

  it.each<[string, (p: any) => void]>([
    ['порожня назва', (p) => (p.name = '   ')],
    ['довга назва', (p) => (p.name = 'а'.repeat(101))],
    ['замала кімната', (p) => (p.room_length = 0.9)],
    ['завелика кімната', (p) => (p.room_width = 20.1)],
    ['розмір текстом', (p) => (p.room_height = '2.7')],
    ['NaN', (p) => (p.room_height = NaN)],
    ['немає сцени', (p) => delete p.scene_data],
    ['інша версія', (p) => (p.scene_data.version = 2)],
    ['об’єкти не список', (p) => (p.scene_data.objects = {})],
    ['забагато об’єктів', (p) => (p.scene_data.objects = Array(501).fill({}))],
    ['об’єкт поза кімнатою', (p) => (p.scene_data.objects[0].x = 700)],
    ['нульова ширина', (p) => (p.scene_data.objects[0].width = 0)],
    ['двері за стіною', (p) => (p.scene_data.openings[0].offset = 430)],
    ['двері вищі за стіну', (p) => (p.scene_data.openings[0].height = 280)],
    ['невідома стіна', (p) => (p.scene_data.openings[0].wall = 'up')],
    ['повтор id', (p) => (p.scene_data.openings[0].id = 'o1')],
    ['неправильний колір', (p) => (p.scene_data.colors.floor = 'red')],
    ['від’ємна ціна', (p) => (p.materials[0].custom_price = -1)],
    ['дві підлоги', (p) => (p.materials[1].surface_type = 'floor')],
  ])('відхиляє: %s', (_name, change) => {
    expect(broken(change)).toThrow();
  });

  it.each([null, undefined, [], 'текст', 5])('відхиляє тіло %j', (body) => {
    expect(() => parseProjectInput(body)).toThrow();
  });
});
