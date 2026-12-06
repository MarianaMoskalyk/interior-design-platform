import { describe, expect, it } from 'vitest';
import { oldScene, validProject } from '../../test/fixture.js';
import { parseProjectInput } from './project-input.js';
import { upgradeScene } from './scene-upgrade.js';

type Draft = ReturnType<typeof validProject>;
const broken = (change: (p: any) => void) => {
  const p: Draft = validProject();
  change(p);
  return () => parseProjectInput(p);
};

const rect = (x: number, y: number, w: number, h: number) => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
];
const addRoom = (p: any, points: object[], id = 'r2') =>
  p.scene_data.rooms.push({ ...p.scene_data.rooms[0], id, points });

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
    ['замала кімната', (p) => (p.scene_data.rooms[0].points = rect(0, 0, 90, 90))],
    ['завелика кімната', (p) => (p.scene_data.rooms[0].points = rect(0, 0, 2001, 450))],
    ['висота текстом', (p) => (p.scene_data.rooms[0].height = '2.7')],
    ['NaN', (p) => (p.scene_data.rooms[0].height = NaN)],
    ['немає кімнат', (p) => (p.scene_data.rooms = [])],
    ['два кути', (p) => p.scene_data.rooms[0].points.splice(2)],
    ['31 кут', (p) => (p.scene_data.rooms[0].points = Array(31).fill({ x: 0, y: 0 }))],
    ['кути навпаки', (p) => p.scene_data.rooms[0].points.reverse()],
    ['стіни перетинаються', (p) => p.scene_data.rooms[0].points.splice(1, 2, { x: 600, y: 450 }, { x: 600, y: 0 })],
    ['кімнати перетинаються', (p) => addRoom(p, rect(500, 0, 400, 300))],
    ['кімната в кімнаті', (p) => addRoom(p, rect(100, 100, 200, 200))],
    ['між кімнатами немає стіни', (p) => addRoom(p, rect(605, 0, 400, 300))],
    ['завеликий план', (p) => addRoom(p, rect(3700, 0, 400, 300))],
    ['повтор кімнати', (p) => addRoom(p, rect(612, 0, 400, 300), 'main')],
    ['матеріал невідомої кімнати', (p) => (p.materials[0].room_id = 'x')],
    ['немає стіни', (p) => (p.scene_data.openings[0].edge = 4)],
    ['невідома кімната дверей', (p) => (p.scene_data.openings[0].roomId = 'x')],
    ['немає сцени', (p) => delete p.scene_data],
    ['інша версія', (p) => (p.scene_data.version = 1)],
    ['об’єкти не список', (p) => (p.scene_data.objects = {})],
    ['забагато об’єктів', (p) => (p.scene_data.objects = Array(501).fill({}))],
    ['об’єкт поза кімнатою', (p) => (p.scene_data.objects[0].x = 700)],
    ['нульова ширина', (p) => (p.scene_data.objects[0].width = 0)],
    ['двері за стіною', (p) => (p.scene_data.openings[0].offset = 430)],
    ['двері вищі за стіну', (p) => (p.scene_data.openings[0].height = 280)],
    ['повтор id', (p) => (p.scene_data.openings[0].id = 'o1')],
    ['неправильний колір', (p) => (p.scene_data.rooms[0].colors.floor = 'red')],
    ['від’ємна ціна', (p) => (p.materials[0].custom_price = -1)],
    ['дві підлоги', (p) => (p.materials[1].surface_type = 'floor')],
    ['невідомий тип прорізу', (p) => (p.scene_data.openings[0].kind = 'hole')],
    ['від’ємна висота від підлоги', (p) => (p.scene_data.objects[0].elevation = -5)],
    ['неправильний колір плінтуса', (p) => (p.scene_data.rooms[0].colors.baseboard = 'white')],
  ])('відхиляє: %s', (_name, change) => {
    expect(broken(change)).toThrow();
  });

  it('зберігає висоту настінного об’єкта', () => {
    const p: any = validProject();
    p.scene_data.objects[0].elevation = 120;
    expect(parseProjectInput(p).scene_data.objects[0]).toMatchObject({
      elevation: 120,
    });
  });

  it('приймає отвір без дверей і плінтус', () => {
    const p: any = validProject();
    p.scene_data.openings[0].kind = 'opening';
    p.scene_data.rooms[0].colors.baseboard = '#8a6a4c';
    p.materials.push({
      room_id: 'main',
      surface_type: 'baseboard',
      material_id: 'baseboard-mdf',
      custom_price: null,
    });
    expect(parseProjectInput(p)).toEqual(p);
  });

  it('приймає кілька кімнат довільної форми й рахує габарити', () => {
    const p: any = validProject();
    addRoom(p, [
      { x: 612, y: 0 },
      { x: 1012, y: 0 },
      { x: 1012, y: 300 },
      { x: 812, y: 300 },
      { x: 812, y: 500 },
      { x: 612, y: 400 },
    ]);
    p.materials.push({ ...p.materials[0], room_id: 'r2' });
    p.room_length = 1;
    expect(parseProjectInput(p)).toMatchObject({
      room_length: 10.12,
      room_width: 5,
      materials: [{}, {}, { room_id: 'r2' }],
    });
  });

  it('старий проєкт перетворюється на правильний новий', () => {
    const size = { length: 6, width: 4.5, height: 2.7 };
    const scene_data = upgradeScene(oldScene(), size);
    expect(scene_data.openings.map((o) => [o.edge, o.offset])).toEqual([
      [1, 350],
      [2, 500],
      [3, 330],
    ]);
    const next = { ...validProject(), scene_data };
    expect(parseProjectInput(next)).toEqual(next);
    expect(upgradeScene(scene_data, size)).toBe(scene_data);
  });

  it.each([null, undefined, [], 'текст', 5])('відхиляє тіло %j', (body) => {
    expect(() => parseProjectInput(body)).toThrow();
  });
});
