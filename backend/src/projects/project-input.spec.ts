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

  it('зберігає шари, ділянки й новий ремонт з ґрунтовкою та шпаклівкою', () => {
    const p: any = validProject();
    const work = {
      renovation: 'new',
      surfaces: { wall: { coats: 2, walls: [0, 2] }, ceiling: { area: 4.5 }, putty: { coats: 3 } },
    };
    p.scene_data.rooms[0].work = work;
    p.materials.push(
      { room_id: p.scene_data.rooms[0].id, surface_type: 'primer', material_id: 'primer-deep', custom_price: null },
      { room_id: p.scene_data.rooms[0].id, surface_type: 'putty', material_id: 'putty-start', custom_price: 300 },
    );
    const out = parseProjectInput(p);
    expect(out.scene_data.rooms[0].work).toEqual(work);
    expect(out.materials.map((m) => m.surface_type)).toContain('putty');
  });

  it('зберігає плитку смугою на вибраних стінах', () => {
    const p: any = validProject();
    const work = { surfaces: { tile: { walls: [1, 3], band: { from: 0, to: 210 } }, wall: { rapport: 64 } } };
    p.scene_data.rooms[0].work = work;
    p.materials.push({ room_id: p.scene_data.rooms[0].id, surface_type: 'tile', material_id: 'tile-metro', custom_price: null });
    expect(parseProjectInput(p).scene_data.rooms[0].work).toEqual(work);
  });

  it.each<[string, object]>([
    ['невідомий вид ремонту', { renovation: 'old' }],
    ['п’ять шарів', { surfaces: { wall: { coats: 5 } } }],
    ['дробові шари', { surfaces: { wall: { coats: 1.5 } } }],
    ['нульова ділянка', { surfaces: { floor: { area: 0 } } }],
    ['стіни для підлоги', { surfaces: { floor: { walls: [0] } } }],
    ['неіснуюча стіна', { surfaces: { wall: { walls: [4] } } }],
    ['порожній список стін', { surfaces: { wall: { walls: [] } } }],
    ['невідома поверхня', { surfaces: { roof: { coats: 1 } } }], // покрівля — у даху, не в кімнаті
    ['смуга для фарби', { surfaces: { wall: { band: { from: 0, to: 150 } } } }],
    ['рапорт для підлоги', { surfaces: { floor: { rapport: 32 } } }],
    ['завеликий рапорт', { surfaces: { wall: { rapport: 200 } } }],
    ['перевернута смуга', { surfaces: { tile: { band: { from: 150, to: 100 } } } }],
    ['смуга вище 20 м', { surfaces: { tile: { band: { from: 0, to: 2500 } } } }],
  ])('відхиляє обсяг робіт: %s', (_, work) => {
    expect(broken((p) => (p.scene_data.rooms[0].work = work))).toThrow();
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

describe('поверхи', () => {
  const twoFloors = () => {
    const p: any = validProject();
    p.scene_data.floors = [
      { id: 'f1', name: 'Поверх 1' },
      { id: 'f2', name: 'Поверх 2' },
    ];
    for (const r of p.scene_data.rooms) r.floor = 'f1';
    for (const o of p.scene_data.objects) o.floor = 'f1';
    // Кімната другого поверху стоїть над першою.
    p.scene_data.rooms.push({ ...p.scene_data.rooms[0], id: 'up', floor: 'f2' });
    return p;
  };

  it('кімнати різних поверхів можуть стояти одна над одною', () => {
    const out = parseProjectInput(twoFloors());
    expect(out.scene_data.floors).toHaveLength(2);
    expect(out.scene_data.rooms.map((r) => r.floor)).toEqual(['f1', 'f2']);
    expect(out.scene_data.objects.every((o) => o.floor === 'f1')).toBe(true);
  });

  it('без позначки кімната й об’єкт — на першому поверсі', () => {
    const p = twoFloors();
    delete p.scene_data.rooms[0].floor;
    delete p.scene_data.objects[0].floor;
    const out = parseProjectInput(p);
    expect(out.scene_data.rooms[0].floor).toBe('f1');
    expect(out.scene_data.objects[0].floor).toBe('f1');
  });

  it.each<[string, (p: any) => void]>([
    ['невідомий поверх', (p) => (p.scene_data.rooms[1].floor = 'x')],
    ['поверх без кімнат', (p) => p.scene_data.floors.push({ id: 'f3', name: 'Поверх 3' })],
    [
      'сім поверхів',
      (p) => {
        p.scene_data.floors = Array.from({ length: 7 }, (_, i) => ({ id: `f${i + 1}`, name: 'П' }));
      },
    ],
    ['повтор поверху', (p) => (p.scene_data.floors[1].id = 'f1')],
    ['порожня назва поверху', (p) => (p.scene_data.floors[0].name = ' ')],
    [
      'об’єкт поза кімнатами свого поверху',
      (p) => {
        p.scene_data.rooms[1].points = rect(700, 0, 300, 300);
        p.scene_data.objects[0].floor = 'f2';
      },
    ],
  ])('відхиляє: %s', (_, change) => {
    const p = twoFloors();
    change(p);
    expect(() => parseProjectInput(p)).toThrow();
  });
});

describe('дах', () => {
  const withRoof = () => {
    const p: any = validProject();
    p.scene_data.roof = { kind: 'gable', pitch: 30, overhang: 40, color: '#8a4b3c' };
    p.materials.push({ room_id: 'roof', surface_type: 'roof', material_id: 'roof-metal', custom_price: null });
    return p;
  };

  it('зберігає дах і покрівлю', () => {
    const out = parseProjectInput(withRoof());
    expect(out.scene_data.roof).toEqual({ kind: 'gable', pitch: 30, overhang: 40, color: '#8a4b3c' });
    expect(out.materials.at(-1)).toMatchObject({ room_id: 'roof', surface_type: 'roof' });
  });

  it.each<[string, (p: any) => void]>([
    ['невідомий вид', (p) => (p.scene_data.roof.kind = 'dome')],
    ['завеликий кут', (p) => (p.scene_data.roof.pitch = 70)],
    ['від’ємний звис', (p) => (p.scene_data.roof.overhang = -5)],
    ['колір словом', (p) => (p.scene_data.roof.color = 'red')],
    ['покрівля без даху', (p) => delete p.scene_data.roof],
    ['покрівля для кімнати', (p) => (p.materials.at(-1).room_id = 'main')],
    ['фарба для даху', (p) => (p.materials.at(-1).surface_type = 'wall')],
  ])('відхиляє: %s', (_, change) => {
    const p = withRoof();
    change(p);
    expect(() => parseProjectInput(p)).toThrow();
  });
});

describe('підкладка плану', () => {
  const JPEG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==';
  const withUnderlay = () => {
    const p: any = validProject();
    p.scene_data.floors = [{ id: 'f1', name: 'Поверх 1' }];
    for (const r of p.scene_data.rooms) r.floor = 'f1';
    for (const o of p.scene_data.objects) o.floor = 'f1';
    p.scene_data.underlays = [
      { floor: 'f1', src: JPEG, x: -100, y: -50, width: 1200, height: 800, opacity: 0.5 },
    ];
    return p;
  };

  it('зберігає підкладку', () => {
    const out = parseProjectInput(withUnderlay());
    expect(out.scene_data.underlays).toEqual([
      { floor: 'f1', src: JPEG, x: -100, y: -50, width: 1200, height: 800, opacity: 0.5 },
    ]);
  });

  it.each<[string, (p: any) => void]>([
    ['не зображення', (p) => (p.scene_data.underlays[0].src = 'https://example.com/plan.jpg')],
    ['PNG замість JPEG', (p) => (p.scene_data.underlays[0].src = 'data:image/png;base64,AAAA')],
    ['завелика', (p) => (p.scene_data.underlays[0].src = JPEG + 'A'.repeat(1_400_000))],
    ['чужий поверх', (p) => (p.scene_data.underlays[0].floor = 'f9')],
    ['дві на поверх', (p) => p.scene_data.underlays.push({ ...p.scene_data.underlays[0] })],
    ['невидима', (p) => (p.scene_data.underlays[0].opacity = 0)],
    ['нульова ширина', (p) => (p.scene_data.underlays[0].width = 0)],
  ])('відхиляє: %s', (_, change) => {
    const p = withUnderlay();
    change(p);
    expect(() => parseProjectInput(p)).toThrow();
  });
});
