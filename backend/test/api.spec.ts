import type { NestExpressApplication } from '@nestjs/platform-express';
import { HttpException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { GeminiClient } from '../src/ai/gemini.client.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { oldScene, validProject } from './fixture.js';

let app: NestExpressApplication;
let prisma: PrismaService;
// Справжній AI у тестах не викликається.
let aiOn = false;
const askAi = vi.fn<(system: string, prompt: string) => Promise<string>>();
const ME = { name: 'Оля', email: 'me@example.com', password: 'test-pass-1' };
const anonymous = () => request(app.getHttpServer());
let me: ReturnType<typeof request.agent>;
const http = () => me;

beforeAll(async () => {
  const module = await Test.createTestingModule({
    imports: [AppModule],
  })
    .overrideProvider(GeminiClient)
    .useValue({ ask: askAi, isConfigured: () => aiOn })
    .compile();
  app = module.createNestApplication<NestExpressApplication>({
    bodyParser: false,
    logger: false,
  });
  configureApp(app);
  await app.init();
  prisma = app.get(PrismaService);
});
afterAll(() => app?.close());

beforeEach(async () => {
  const [{ db }] = await prisma.$queryRaw<
    { db: string }[]
  >`select current_database() as db`;
  if (db !== 'roomplan_test') throw new Error('Не тестова база');
  await prisma.project.deleteMany();
  askAi.mockReset();
  await prisma.user.deleteMany();
  me = request.agent(app.getHttpServer());
  await me.post('/api/auth/register').send(ME).expect(201);
});

const createProject = async () =>
  (await http().post('/api/projects').send(validProject()).expect(201)).body;

describe('каталог', () => {
  it('віддає об’єкти з числовими розмірами', async () => {
    const { body } = await http().get('/api/catalog-items').expect(200);
    expect(body).toHaveLength(43);
    expect(body.find((i: any) => i.id === 'sofa')).toMatchObject({
      name: 'Диван',
      category: 'furniture',
      width: 180,
    });
  });

  it('віддає матеріали, ціна може бути порожня', async () => {
    const { body } = await http().get('/api/materials').expect(200);
    expect(body.find((m: any) => m.id === 'laminate')).toMatchObject({
      coverage_per_unit: 2.2,
      price_per_unit: 836,
    });
    expect(
      body.find((m: any) => m.id === 'microcement').price_per_unit,
    ).toBeNull();
  });
});

describe('проєкти', () => {
  it('зберігає й повертає сцену без змін', async () => {
    const { id } = await createProject();
    const next = validProject();
    next.name = 'Нова назва';
    next.scene_data.objects[0].x = 123.4;
    next.scene_data.objects[0].rotation = 45;
    next.materials = [next.materials[0]];
    await http().put(`/api/projects/${id}`).send(next).expect(200);
    const { body } = await http().get(`/api/projects/${id}`).expect(200);
    expect(body).toMatchObject(next);
    expect(body.materials).toHaveLength(1);
  });

  it('зберігає обсяг робіт, ґрунтовку й шпаклівку', async () => {
    const p: any = validProject();
    const room = p.scene_data.rooms[0].id;
    p.scene_data.rooms[0].work = {
      renovation: 'new',
      surfaces: { wall: { coats: 2, walls: [1] }, putty: { coats: 3 } },
    };
    p.materials.push(
      { room_id: room, surface_type: 'primer', material_id: 'primer-deep', custom_price: null },
      { room_id: room, surface_type: 'putty', material_id: 'putty-finish', custom_price: 400 },
    );
    const { id } = (await http().post('/api/projects').send(p).expect(201)).body;
    const { body } = await http().get(`/api/projects/${id}`).expect(200);
    expect(body.scene_data.rooms[0].work).toEqual(p.scene_data.rooms[0].work);
    expect(body.materials).toEqual(expect.arrayContaining([
      expect.objectContaining({ surface_type: 'putty', material_id: 'putty-finish', custom_price: 400 }),
      expect.objectContaining({ surface_type: 'primer', material_id: 'primer-deep' }),
    ]));
  });

  it('показує список і видаляє', async () => {
    const { id } = await createProject();
    const { body } = await http().get('/api/projects').expect(200);
    expect(body).toHaveLength(1);
    expect(body[0]).toMatchObject({ id, name: 'Вітальня', room_length: 6 });
    await http().delete(`/api/projects/${id}`).expect(204);
    await http().get(`/api/projects/${id}`).expect(404);
    expect(await prisma.projectMaterial.count()).toBe(0);
  });

  it('після невдалого збереження лишає попередні дані', async () => {
    const { id } = await createProject();
    const bad = validProject();
    bad.name = 'Не має зберегтися';
    bad.materials[0].material_id = 'nemaye';
    await http().put(`/api/projects/${id}`).send(bad).expect(400);
    bad.materials[0].material_id = 'wall-paint';
    await http().put(`/api/projects/${id}`).send(bad).expect(400);
    const { body } = await http().get(`/api/projects/${id}`).expect(200);
    expect(body).toMatchObject(validProject());
  });

  it('відкриває проєкт, збережений до появи кількох кімнат', async () => {
    const { id } = await createProject();
    await prisma.project.update({
      where: { id },
      data: { scene_data: oldScene() },
    });
    const { body } = await http().get(`/api/projects/${id}`).expect(200);
    expect(body.scene_data.version).toBe(2);
    expect(body.scene_data.rooms[0].points).toHaveLength(4);
    expect(body.materials[0].room_id).toBe('main');
    await http().put(`/api/projects/${id}`).send(body).expect(200);
    const copy = await http().post(`/api/projects/${id}/duplicate`).expect(201);
    expect(copy.body.scene_data).toEqual(body.scene_data);
  });

  it('зберігає матеріали кожної кімнати окремо', async () => {
    const p: any = validProject();
    p.scene_data.rooms.push({
      ...p.scene_data.rooms[0],
      id: 'r2',
      points: p.scene_data.rooms[0].points.map((q: any) => ({
        x: q.x + 612,
        y: q.y,
      })),
    });
    p.materials.push({ ...p.materials[0], room_id: 'r2', custom_price: 5 });
    const { body } = await http().post('/api/projects').send(p).expect(201);
    expect(body).toMatchObject({ ...p, room_length: 12.12 });
    const copy = await http()
      .post(`/api/projects/${body.id}/duplicate`)
      .expect(201);
    expect(copy.body.materials).toHaveLength(3);
  });

  it('не дає доступу до чужого проєкту', async () => {
    const { materials: _m, ...data } = validProject();
    await prisma.user.create({
      data: { id: 'other', name: 'x', email: 'x@x', password_hash: '!' },
    });
    const { id } = await prisma.project.create({
      data: { ...data, user_id: 'other' },
    });
    await http().get(`/api/projects/${id}`).expect(404);
    await http().put(`/api/projects/${id}`).send(validProject()).expect(404);
    await http().delete(`/api/projects/${id}`).expect(404);
    expect((await http().get('/api/projects')).body).toEqual([]);
    expect(await prisma.project.count()).toBe(1);
  });

  it('відповідає 404 на невідомий id і 400 на неправильні дані', async () => {
    await http().get('/api/projects/nemaye').expect(404);
    await http().put('/api/projects/nemaye').send(validProject()).expect(404);
    const { body } = await http().post('/api/projects').send({}).expect(400);
    expect(body.message).toContain('Сцена');
    await http()
      .post('/api/projects')
      .set('Content-Type', 'application/json')
      .send('{зламано')
      .expect(400);
  });

  it('приймає 500 об’єктів, але не завеликий запит', async () => {
    const big = validProject();
    big.scene_data.objects = Array.from({ length: 500 }, (_, i) => ({
      ...big.scene_data.objects[0],
      id: `obj-${i}`,
    }));
    await http().post('/api/projects').send(big).expect(201);
    // Межа — 10 МБ: підкладки планів до 1 МБ на кожен із 6 поверхів.
    const huge = { ...validProject(), junk: 'a'.repeat(10_600_000) };
    await http().post('/api/projects').send(huge).expect(413);
  });
});

describe('копія та перейменування', () => {
  it('перейменовує, не чіпаючи сцену', async () => {
    const { id } = await createProject();
    const { body } = await http()
      .patch(`/api/projects/${id}`)
      .send({ name: ' Кухня ' })
      .expect(200);
    expect(body).toMatchObject({ ...validProject(), name: 'Кухня' });
    await http().patch(`/api/projects/${id}`).send({ name: ' ' }).expect(400);
  });

  it('копія має ті самі дані й не залежить від оригіналу', async () => {
    const { id } = await createProject();
    await http()
      .patch(`/api/projects/${id}`)
      .send({ name: 'а'.repeat(100) })
      .expect(200);
    const { body } = await http()
      .post(`/api/projects/${id}/duplicate`)
      .expect(201);
    expect(body.id).not.toBe(id);
    expect(body.name).toHaveLength(100);
    expect(body.name).toMatch(/ \(копія\)$/);
    const { name: _n, ...rest } = validProject();
    expect(body).toMatchObject(rest);
    await http().delete(`/api/projects/${id}`).expect(204);
    await http().get(`/api/projects/${body.id}`).expect(200);
  });

  it('недоступні для чужого проєкту', async () => {
    const { id } = await createProject();
    const other = request.agent(app.getHttpServer());
    await other
      .post('/api/auth/register')
      .send({ ...ME, email: 'other@example.com' })
      .expect(201);
    await other.patch(`/api/projects/${id}`).send({ name: 'x' }).expect(404);
    await other.post(`/api/projects/${id}/duplicate`).expect(404);
    await anonymous().post(`/api/projects/${id}/duplicate`).expect(401);
    await anonymous().patch(`/api/projects/${id}`).expect(401);
  });
});

describe('посилання для перегляду', () => {
  const share = (id: string, is_shared: unknown) =>
    http().put(`/api/projects/${id}/share`).send({ is_shared });

  it('відкриває проєкт без входу й не показує зайвого', async () => {
    const { id, updated_at } = await createProject();
    const off = await http().get(`/api/projects/${id}/share`).expect(200);
    expect(off.body).toEqual({ share_token: null });
    const { body } = await share(id, true).expect(200);
    expect(body.share_token).toMatch(/^[\w-]{32}$/);
    const again = await share(id, true).expect(200);
    expect(again.body).toEqual(body);

    const view = await anonymous()
      .get(`/api/shared/${body.share_token}`)
      .expect(200);
    expect(view.headers['cache-control']).toBe('no-store');
    expect(view.body).toMatchObject(validProject());
    for (const key of ['id', 'user_id', 'description', 'share_token'])
      expect(view.body).not.toHaveProperty(key);
    // Дата зміни проєкту лишається тією самою.
    expect(view.body.updated_at).toBe(updated_at);
    // Посилання не дає прав на зміну.
    await anonymous().put(`/api/projects/${id}`).send(validProject()).expect(401);
  });

  it('після вимкнення не працює, а нове посилання інше', async () => {
    const { id } = await createProject();
    const first = (await share(id, true)).body.share_token;
    const off = await share(id, false).expect(200);
    expect(off.body).toEqual({ share_token: null });
    await anonymous().get(`/api/shared/${first}`).expect(404);
    const second = (await share(id, true)).body.share_token;
    expect(second).not.toBe(first);
    await anonymous().get(`/api/shared/${first}`).expect(404);
    await anonymous().get(`/api/shared/${second}`).expect(200);
  });

  it('збереження не вимикає, а копія не має посилання', async () => {
    const { id } = await createProject();
    const token = (await share(id, true)).body.share_token;
    const changed = { ...validProject(), name: 'Нова назва' };
    await http().put(`/api/projects/${id}`).send(changed).expect(200);
    const view = await anonymous().get(`/api/shared/${token}`).expect(200);
    expect(view.body.name).toBe('Нова назва');
    const copy = await http().post(`/api/projects/${id}/duplicate`).expect(201);
    const state = await http().get(`/api/projects/${copy.body.id}/share`);
    expect(state.body).toEqual({ share_token: null });
    await http().delete(`/api/projects/${id}`).expect(204);
    await anonymous().get(`/api/shared/${token}`).expect(404);
  });

  it('керує лише власник, дані перевіряються', async () => {
    const { id } = await createProject();
    const other = request.agent(app.getHttpServer());
    await other
      .post('/api/auth/register')
      .send({ ...ME, email: 'other@example.com' })
      .expect(201);
    const url = `/api/projects/${id}/share`;
    await other.get(url).expect(404);
    await other.put(url).send({ is_shared: true }).expect(404);
    await anonymous().put(url).send({ is_shared: true }).expect(401);
    await share(id, 'так').expect(400);
    await http().put(url).expect(400);
    await anonymous().get('/api/shared/null').expect(404);
  });
});

describe('список покупок', () => {
  const shopping = {
    budget: 50000,
    entries: { 'm:main:wall': { price: null, bought: true }, 'i:Диван:180:90:80': { price: 18999.5, bought: false } },
  };

  it('зберігає покупки окремо від сцени й не змінює дату проєкту', async () => {
    const { id, updated_at } = await createProject();
    const fresh = await http().get(`/api/projects/${id}`).expect(200);
    expect(fresh.body.shopping).toBeNull();
    const saved = await http().put(`/api/projects/${id}/shopping`).send(shopping).expect(200);
    expect(saved.body).toEqual(shopping);
    const { body } = await http().get(`/api/projects/${id}`).expect(200);
    expect(body.shopping).toEqual(shopping);
    expect(body.updated_at).toBe(updated_at);
    // Збереження сцени покупок не стирає, копія їх переймає.
    await http().put(`/api/projects/${id}`).send(validProject()).expect(200);
    const copy = await http().post(`/api/projects/${id}/duplicate`).expect(201);
    expect(copy.body.shopping).toEqual(shopping);
    expect((await http().get(`/api/projects/${id}`)).body.shopping).toEqual(shopping);
  });

  it('не показує покупки за посиланням', async () => {
    const { id } = await createProject();
    await http().put(`/api/projects/${id}/shopping`).send(shopping).expect(200);
    const { body } = await http().put(`/api/projects/${id}/share`).send({ is_shared: true });
    const view = await anonymous().get(`/api/shared/${body.share_token}`).expect(200);
    expect(view.body).not.toHaveProperty('shopping');
  });

  it('перевіряє дані й доступ', async () => {
    const { id } = await createProject();
    const url = `/api/projects/${id}/shopping`;
    for (const bad of [
      { budget: -1 },
      { budget: '100' },
      { entries: { a: { bought: 'так' } } },
      { entries: { a: { bought: true, price: -5 } } },
      { entries: { a: { bought: true, note: 'x' } } },
      { entries: [] },
      { budget: 1, extra: true },
    ])
      await http().put(url).send(bad).expect(400);
    await anonymous().put(url).send(shopping).expect(401);
    const other = request.agent(app.getHttpServer());
    await other
      .post('/api/auth/register')
      .send({ ...ME, email: 'buyer@example.com' })
      .expect(201);
    await other.put(url).send(shopping).expect(404);
  });
});

describe('етапи ремонту', () => {
  it('зберігає дату й виконані етапи окремо від сцени', async () => {
    const { id, updated_at } = await createProject();
    const url = `/api/projects/${id}/stages`;
    const stages = { start: '2026-12-14', done: ['prep', 'electric-rough'], list: null, weekend: 'sun', crew: 2 };
    expect((await http().get(`/api/projects/${id}`)).body.stages).toBeNull();
    const saved = await http().put(url).send({ ...stages, done: [...stages.done, 'prep'] }).expect(200);
    expect(saved.body).toEqual(stages);
    expect((await http().get(`/api/projects/${id}`)).body.updated_at).toBe(updated_at);
    await http().put(`/api/projects/${id}`).send(validProject()).expect(200);
    const { body } = await http().get(`/api/projects/${id}`);
    expect(body.stages).toEqual(stages);
    const { body: share } = await http().put(`/api/projects/${id}/share`).send({ is_shared: true });
    const view = await anonymous().get(`/api/shared/${share.share_token}`).expect(200);
    expect(view.body).not.toHaveProperty('stages');
    for (const bad of [
      { start: '14.12.2026' },
      { start: '2026-13-40' },
      { done: 'prep' },
      { done: ['DROP TABLE'] },
      { done: [], extra: 1 },
    ])
      await http().put(url).send(bad).expect(400);
    await anonymous().put(url).send(stages).expect(401);
  });

  it('зберігає власні етапи й вихідні', async () => {
    const { id } = await createProject();
    const url = `/api/projects/${id}/stages`;
    const list = [
      { id: 'prep', title: '  Демонтаж   старого ', works: ['Зняти плитку', ' '], days: 3 },
      { id: 'custom-1', title: 'Вікна', works: [], days: 2 },
      { id: 'leveling', title: 'Шпаклівка', works: [], days: 5, wait: 3, work: 2.75 },
    ];
    const saved = await http()
      .put(url)
      .send({ start: null, done: ['custom-1'], list, weekend: 'sat-sun', crew: 3 })
      .expect(200);
    expect(saved.body).toEqual({
      start: null,
      done: ['custom-1'],
      list: [
        { id: 'prep', title: 'Демонтаж старого', works: ['Зняти плитку'], days: 3 },
        list[1],
        list[2],
      ],
      weekend: 'sat-sun',
      crew: 3,
    });
    expect((await http().get(`/api/projects/${id}`)).body.stages).toEqual(saved.body);
    const stage = list[1];
    for (const bad of [
      { list: 'prep' },
      { list: [{ ...stage, days: 0 }] },
      { list: [{ ...stage, days: 1.5 }] },
      { list: [{ ...stage, title: '' }] },
      { list: [{ ...stage, id: 'Вікна' }] },
      { list: [{ ...stage, works: ['x'.repeat(201)] }] },
      { list: [{ ...stage, color: 'red' }] },
      { list: [stage, stage] },
      { list: Array.from({ length: 41 }, (_, i) => ({ ...stage, id: `s-${i}` })) },
      { weekend: 'mon' },
      { crew: 0 },
      { crew: 11 },
      { crew: 2.5 },
      { list: [{ ...stage, wait: 2 }] },
      { list: [{ ...stage, wait: -1 }] },
      { list: [{ ...stage, work: 0 }] },
      { list: [{ ...stage, work: '1' }] },
    ])
      await http().put(url).send(bad).expect(400);
  });
});

describe('регіон і робота', () => {
  it('зберігає налаштування цін і перевіряє їх', async () => {
    const { id, updated_at } = await createProject();
    const url = `/api/projects/${id}/pricing`;
    expect((await http().get(`/api/projects/${id}`)).body.pricing).toBeNull();
    const pricing = { region: 'lviv', labor: true };
    expect((await http().put(url).send(pricing).expect(200)).body).toEqual(pricing);
    const { body } = await http().get(`/api/projects/${id}`);
    expect(body).toMatchObject({ pricing, updated_at });
    for (const bad of [{ region: 'paris', labor: true }, { region: 'lviv' }, { region: 'lviv', labor: 1 }, { region: 'kyiv', labor: false, x: 1 }])
      await http().put(url).send(bad).expect(400);
    await anonymous().put(url).send(pricing).expect(401);
  });
});

describe('коментарі за посиланням', () => {
  const shared = async () => {
    const { id } = await createProject();
    const { body } = await http().put(`/api/projects/${id}/share`).send({ is_shared: true });
    return { id, token: body.share_token as string };
  };

  it('гість залишає коментар, власник бачить і позначає', async () => {
    const { id, token } = await shared();
    const url = `/api/shared/${token}/comments`;
    expect((await anonymous().get(url).expect(200)).body).toEqual([]);
    const { body: added } = await anonymous()
      .post(url)
      .send({ author: '  Майстер  Іван ', text: 'Розетку\n\n\n\nвище', room_id: 'main' })
      .expect(201);
    expect(added).toMatchObject({
      author: 'Майстер Іван',
      text: 'Розетку\n\nвище',
      room_id: 'main',
      resolved: false,
    });
    await anonymous().post(url).send({ author: 'Оля', text: 'Загалом добре' }).expect(201);

    const own = `/api/projects/${id}/comments`;
    const { body: list } = await http().get(own).expect(200);
    expect(list.map((c: { text: string }) => c.text)).toEqual(['Розетку\n\nвище', 'Загалом добре']);
    const { body: done } = await http()
      .patch(`${own}/${added.id}`)
      .send({ resolved: true })
      .expect(200);
    expect(done.resolved).toBe(true);
    expect((await anonymous().get(url)).body[0].resolved).toBe(true);
    await http().delete(`${own}/${added.id}`).expect(204);
    await http().delete(`${own}/${added.id}`).expect(404);
    expect((await http().get(own)).body).toHaveLength(1);
    // Коментарі не міняють сам проєкт і зникають разом із ним.
    await http().delete(`/api/projects/${id}`).expect(204);
    expect(await prisma.comment.count()).toBe(0);
  });

  it('перевіряє дані й доступ', async () => {
    const { id, token } = await shared();
    const url = `/api/shared/${token}/comments`;
    for (const bad of [
      { author: '', text: 'x' },
      { author: 'Я', text: '   ' },
      { author: 'Я', text: 'x'.repeat(1001) },
      { author: 'x'.repeat(61), text: 'x' },
      { author: 'Я', text: 'x', room_id: 'kitchen' },
      { author: 'Я', text: 'x', resolved: true },
    ])
      await anonymous().post(url).send(bad).expect(400);
    await anonymous().post('/api/shared/nope/comments').send({ author: 'Я', text: 'x' }).expect(404);

    const { body: c } = await anonymous().post(url).send({ author: 'Я', text: 'x' }).expect(201);
    const own = `/api/projects/${id}/comments`;
    const other = request.agent(app.getHttpServer());
    await other.post('/api/auth/register').send({ ...ME, email: 'other@example.com' }).expect(201);
    await other.get(own).expect(404);
    await other.patch(`${own}/${c.id}`).send({ resolved: true }).expect(404);
    await other.delete(`${own}/${c.id}`).expect(404);
    await anonymous().get(own).expect(401);
    await http().patch(`${own}/${c.id}`).send({ resolved: 'так' }).expect(400);

    // Закрили доступ — коментувати більше не можна.
    await http().put(`/api/projects/${id}/share`).send({ is_shared: false });
    await anonymous().get(url).expect(404);
    await anonymous().post(url).send({ author: 'Я', text: 'x' }).expect(404);
    expect((await http().get(own)).body).toHaveLength(1);
  });

  it('обмежує кількість коментарів', async () => {
    const { id, token } = await shared();
    await prisma.comment.createMany({
      data: Array.from({ length: 200 }, (_, i) => ({ project_id: id, author: 'A', text: `${i}` })),
    });
    await anonymous().post(`/api/shared/${token}/comments`).send({ author: 'Я', text: 'x' }).expect(400);
  });
});

describe('AI-порадник', () => {
  it('каже, чи підключено AI, і не видає ключ', async () => {
    await anonymous().get('/api/ai/status').expect(401);
    expect((await http().get('/api/ai/status').expect(200)).body).toEqual({
      configured: false,
    });
    aiOn = true;
    expect((await http().get('/api/ai/status').expect(200)).body).toEqual({
      configured: true,
    });
    aiOn = false;
  });

  const path = (id: string) => `/api/projects/${id}/ai-advice`;

  it('описує кімнату, відповідає й зберігає історію', async () => {
    const { id } = await createProject();
    askAi.mockResolvedValue('Поставте диван ближче до вікна');
    const { body } = await http()
      .post(path(id))
      .send({ prompt: ' Куди диван? ' })
      .expect(201);
    expect(body).toMatchObject({
      prompt: 'Куди диван?',
      response: 'Поставте диван ближче до вікна',
    });
    const sent = askAi.mock.calls[0][1];
    expect(sent).toContain('Кімната «Вітальня»: площа 27 м², висота 2.7 м');
    expect(sent).toContain('Диван: 180×90×80 см');
    expect(sent).toContain('Ламінат, 900.5 грн');
    expect(sent).not.toContain(ME.email);
    const list = (await http().get(path(id)).expect(200)).body;
    expect(list).toHaveLength(1);
  });

  it('збій AI не зачіпає проєкт', async () => {
    const { id } = await createProject();
    askAi.mockRejectedValue(new HttpException('AI недоступний', 503));
    const res = await http().post(path(id)).send({ prompt: 'x' }).expect(503);
    expect(res.body.message).toBe('AI недоступний');
    expect((await http().get(path(id))).body).toEqual([]);
    await http().put(`/api/projects/${id}`).send(validProject()).expect(200);
  });

  it('перевіряє запитання й доступ', async () => {
    const { id } = await createProject();
    for (const prompt of ['  ', 5, 'а'.repeat(1001)])
      await http().post(path(id)).send({ prompt }).expect(400);
    await http().post(path(id)).expect(400);
    await http().post(path('nemaye')).send({ prompt: 'x' }).expect(404);
    await http().get(path('nemaye')).expect(404);
    expect(askAi).not.toHaveBeenCalled();
  });

  it('обмежує кількість запитань за хвилину', async () => {
    const { id } = await createProject();
    askAi.mockResolvedValue('ок');
    const codes: number[] = [];
    for (let i = 0; i < 11; i++)
      codes.push((await http().post(path(id)).send({ prompt: 'x' })).status);
    expect(codes).toContain(429);
    expect(askAi.mock.calls.length).toBeLessThanOrEqual(10);
  });
});

describe('вхід', () => {
  const cookieOf = (res: request.Response) =>
    String(res.headers['set-cookie']?.[0] ?? '');

  it('реєструє, не показує хеш і не дає роль адміністратора', async () => {
    const res = await anonymous()
      .post('/api/auth/register')
      .send({
        name: ' Іван ',
        email: ' Ivan@Example.com ',
        password: 'another-pass',
        role: 'admin',
      })
      .expect(201);
    expect(res.body.user).toEqual({
      id: expect.any(String),
      name: 'Іван',
      email: 'ivan@example.com',
      role: 'user',
    });
    expect(cookieOf(res)).toMatch(/HttpOnly/i);
    expect(cookieOf(res)).toMatch(/SameSite=Lax/i);
    const row = await prisma.user.findUniqueOrThrow({
      where: { email: 'ivan@example.com' },
    });
    expect(row.password_hash).not.toContain('another-pass');
  });

  it('не реєструє ту саму пошту двічі', async () => {
    await anonymous()
      .post('/api/auth/register')
      .send({ ...ME, email: 'ME@example.com' })
      .expect(409);
  });

  it.each([
    { name: '' },
    { email: 'не пошта' },
    { password: 'коротко' },
    { password: 'а'.repeat(129) },
    { password: 12345678 },
  ])('відхиляє реєстрацію %j', async (bad) => {
    await anonymous()
      .post('/api/auth/register')
      .send({ ...ME, email: 'new@example.com', ...bad })
      .expect(400);
  });

  it('входить, пам’ятає користувача й виходить', async () => {
    const agent = request.agent(app.getHttpServer());
    expect((await agent.get('/api/auth/me')).body).toEqual({ user: null });
    await agent.post('/api/auth/login').send(ME).expect(200);
    expect((await agent.get('/api/auth/me')).body.user.email).toBe(ME.email);
    await agent.get('/api/projects').expect(200);
    await agent.post('/api/auth/logout').expect(204);
    await agent.get('/api/projects').expect(401);
  });

  it('без «Запам’ятати мене» сеанс діє до закриття браузера', async () => {
    const cookie = async (extra: object) =>
      (
        await anonymous()
          .post('/api/auth/login')
          .send({ ...ME, ...extra })
          .expect(200)
      ).headers['set-cookie'][0];
    expect(await cookie({})).toMatch(/Max-Age/);
    expect(await cookie({ remember: true })).toMatch(/Max-Age/);
    expect(await cookie({ remember: false })).not.toMatch(/Max-Age|Expires/);
  });

  it('однаково відповідає на хибний пароль і невідому пошту', async () => {
    const a = await anonymous()
      .post('/api/auth/login')
      .send({ ...ME, password: 'wrong-pass' })
      .expect(401);
    const b = await anonymous()
      .post('/api/auth/login')
      .send({ ...ME, email: 'nobody@example.com' })
      .expect(401);
    expect(a.body).toEqual(b.body);
  });

  it('обмежує підбір пароля', async () => {
    const email = 'brute@example.com';
    let status = 0;
    for (let i = 0; i < 11; i++)
      ({ status } = await anonymous()
        .post('/api/auth/login')
        .send({ email, password: 'x' }));
    expect(status).toBe(429);
    await anonymous().post('/api/auth/login').send(ME).expect(200);
  });

  it('без входу проєкти й AI закриті, каталог відкритий', async () => {
    const { id } = await createProject();
    await anonymous().get('/api/projects').expect(401);
    await anonymous().post('/api/projects').send(validProject()).expect(401);
    await anonymous().get(`/api/projects/${id}`).expect(401);
    await anonymous().put(`/api/projects/${id}`).send({}).expect(401);
    await anonymous().delete(`/api/projects/${id}`).expect(401);
    await anonymous().get(`/api/projects/${id}/ai-advice`).expect(401);
    await anonymous()
      .post(`/api/projects/${id}/ai-advice`)
      .send({ prompt: 'x' })
      .expect(401);
    await anonymous().get('/api/materials').expect(200);
  });

  it('не приймає підроблений сеанс і сеанс видаленого користувача', async () => {
    await anonymous()
      .get('/api/projects')
      .set('Cookie', 'roomplan_session=a.b.c')
      .expect(401);
    await prisma.user.deleteMany();
    await http().get('/api/projects').expect(401);
  });
});

describe('налаштування', () => {
  const agentLogin = async (password = ME.password) => {
    const agent = request.agent(app.getHttpServer());
    await agent.post('/api/auth/login').send({ ...ME, password }).expect(200);
    return agent;
  };
  const NEW = 'new-test-pass-2';

  it('змінює ім’я, але не пошту й не роль', async () => {
    const { body } = await http()
      .patch('/api/auth/me')
      .send({ name: ' Ольга ', email: 'x@example.com', role: 'admin' })
      .expect(200);
    expect(body.user).toMatchObject({
      name: 'Ольга',
      email: ME.email,
      role: 'user',
    });
    expect(body.user).not.toHaveProperty('password_hash');
    await http().patch('/api/auth/me').send({ name: ' ' }).expect(400);
  });

  it('зміна пароля лишає цей сеанс і завершує інші', async () => {
    const other = await agentLogin();
    const res = await http()
      .put('/api/auth/password')
      .send({ current: ME.password, password: NEW })
      .expect(200);
    expect(res.body.user).not.toHaveProperty('password_hash');
    await http().get('/api/projects').expect(200);
    await other.get('/api/projects').expect(401);
    await anonymous().post('/api/auth/login').send(ME).expect(401);
    await agentLogin(NEW);
  });

  it('без правильного поточного пароля нічого не змінює', async () => {
    const put = (body: object) => http().put('/api/auth/password').send(body);
    await put({ current: 'wrong-pass', password: NEW }).expect(400);
    await put({ password: NEW }).expect(400);
    await put({ current: ME.password, password: 'мало' }).expect(400);
    await http().delete('/api/auth/me').send({ current: 'nope' }).expect(400);
    await http().delete('/api/auth/me').expect(400);
    await http().get('/api/projects').expect(200);
    await agentLogin();
  });

  it('обмежує підбір поточного пароля', async () => {
    let status = 0;
    for (let i = 0; i < 11; i++)
      ({ status } = await http()
        .delete('/api/auth/me')
        .send({ current: 'nope' }));
    expect(status).toBe(429);
    expect(await prisma.user.count()).toBe(1);
  });

  it('видаляє лише свій акаунт разом із проєктами', async () => {
    await createProject();
    const other = request.agent(app.getHttpServer());
    await other
      .post('/api/auth/register')
      .send({ ...ME, email: 'other@example.com' })
      .expect(201);
    await other.post('/api/projects').send(validProject()).expect(201);
    await http()
      .delete('/api/auth/me')
      .send({ current: ME.password })
      .expect(204);
    await http().get('/api/projects').expect(401);
    expect(await prisma.user.count()).toBe(1);
    expect((await other.get('/api/projects')).body).toHaveLength(1);
    expect(await prisma.project.count()).toBe(1);
  });

  it('закриті для гостей', async () => {
    await anonymous().patch('/api/auth/me').send({ name: 'x' }).expect(401);
    await anonymous().put('/api/auth/password').send({}).expect(401);
    await anonymous().delete('/api/auth/me').send({}).expect(401);
  });
});

describe('адміністратор', () => {
  const item = {
    name: 'Пуф',
    category: 'furniture',
    width: 40,
    depth: 40.5,
    height: 45,
    model_url: 'procedural://armchair',
  };
  const material = {
    name: 'Фарба тестова',
    surface_type: 'wall',
    unit: 'liter',
    coverage_per_unit: 8.5,
    price_per_unit: 199.99,
    texture_url: 'procedural://plain?colors=ffffff,aabbcc',
  };
  beforeEach(async () => {
    await prisma.user.update({
      where: { email: ME.email },
      data: { role: 'admin' },
    });
  });
  afterEach(async () => {
    await prisma.project.deleteMany();
    await prisma.catalogItem.deleteMany({ where: { name: item.name } });
    await prisma.catalogModel.deleteMany();
    await prisma.material.deleteMany({ where: { name: material.name } });
  });
  const find = async (path: string, id: string) =>
    (await http().get(`/api/${path}`)).body.find((x: any) => x.id === id);

  it.each([
    ['catalog-items', item, { name: 'Пуф', width: 60 }],
    ['materials', material, { price_per_unit: null }],
  ])('%s: додає, змінює, видаляє', async (path, data, patch) => {
    const { id } = (
      await http().post(`/api/admin/${path}`).send(data).expect(201)
    ).body;
    expect(await find(path, id)).toMatchObject(data);
    const next = { ...data, ...patch };
    await http().put(`/api/admin/${path}/${id}`).send(next).expect(200);
    expect(await find(path, id)).toMatchObject(next);
    await http().delete(`/api/admin/${path}/${id}`).expect(204);
    expect(await find(path, id)).toBeUndefined();
    await http().delete(`/api/admin/${path}/${id}`).expect(404);
    await http().put(`/api/admin/${path}/${id}`).send(data).expect(404);
  });

  it('не дає видалити матеріал, який є в проєкті', async () => {
    const { id } = (
      await http().post('/api/admin/materials').send(material).expect(201)
    ).body;
    const p = validProject();
    p.materials = [{ room_id: 'main', surface_type: 'wall', material_id: id, custom_price: null }];
    await http().post('/api/projects').send(p).expect(201);
    await http().delete(`/api/admin/materials/${id}`).expect(409);
    expect(await find('materials', id)).toBeDefined();
  });

  it('зберігає зв’язок із наявними проєктами', async () => {
    await http()
      .put('/api/admin/catalog-items/sofa')
      .send({ ...item, category: 'door' })
      .expect(400);
    await http()
      .put('/api/admin/materials/wall-paint')
      .send({ ...material, surface_type: 'floor' })
      .expect(400);
  });

  it.each([
    ['catalog-items', item, { name: ' ' }],
    ['catalog-items', item, { category: 'інше' }],
    ['catalog-items', item, { width: 0 }],
    ['catalog-items', item, { height: 1001 }],
    ['catalog-items', item, { width: '40' }],
    ['catalog-items', item, { category: 'door', width: 20 }],
    ['catalog-items', item, { model_url: 'https://example.com/x' }],
    ['materials', material, { name: 'а'.repeat(101) }],
    ['materials', material, { unit: 'кг' }],
    ['materials', material, { coverage_per_unit: 0 }],
    ['materials', material, { price_per_unit: -1 }],
    ['materials', material, { surface_type: 'baseboard' }],
    ['materials', material, { unit: 'piece' }],
    ['catalog-items', item, { category: 'opening', width: 20 }],
    ['materials', material, { texture_url: 'procedural://tile?colors=red' }],
  ])('%s: відхиляє %j', async (path, data, bad) => {
    await http()
      .post(`/api/admin/${path}`)
      .send({ ...(data as object), ...(bad as object) })
      .expect(400);
  });

  /** Найменший правильний .glb: лише заголовок і порожній JSON. */
  const glb = () => {
    const json = Buffer.from('{"asset":{"version":"2.0"}}  ');
    const head = Buffer.alloc(20);
    head.write('glTF', 0, 'ascii');
    head.writeUInt32LE(2, 4);
    head.writeUInt32LE(20 + json.length, 8);
    head.writeUInt32LE(json.length, 12);
    head.write('JSON', 16, 'ascii');
    return Buffer.concat([head, json]);
  };
  const PHOTO = 'data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';

  it('приймає фото й завантажену модель і віддає файл', async () => {
    const file = glb();
    const { body: up } = await http()
      .post('/api/admin/models')
      .send({ data: file.toString('base64') })
      .expect(201);
    expect(up.model_url).toMatch(/^model:\/\/[0-9a-f-]{36}$/);
    const data = { ...item, model_url: up.model_url, icon_url: PHOTO };
    const { id } = (await http().post('/api/admin/catalog-items').send(data).expect(201)).body;
    expect(await find('catalog-items', id)).toMatchObject(data);

    const modelId = up.model_url.slice('model://'.length);
    const got = await anonymous()
      .get(`/api/models/${modelId}`)
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(got.headers['content-type']).toContain('model/gltf-binary');
    expect(Buffer.compare(got.body as Buffer, file)).toBe(0);
    await anonymous().get('/api/models/nope').expect(404);

    // Модель, яку замінили, видаляється, коли їй уже понад годину.
    await prisma.catalogModel.update({
      where: { id: modelId },
      data: { created_at: new Date(Date.now() - 2 * 60 * 60 * 1000) },
    });
    await http().put(`/api/admin/catalog-items/${id}`).send(item).expect(200);
    expect(await prisma.catalogModel.count({ where: { id: modelId } })).toBe(0);
  });

  it('відхиляє не .glb, чужі моделі й погані фото', async () => {
    for (const data of ['', 'aGVsbG8gd29ybGQgaGVsbG8gd29ybGQ=', glb().subarray(0, 30).toString('base64')])
      await http().post('/api/admin/models').send({ data }).expect(400);
    const missing = 'model://00000000-0000-0000-0000-000000000000';
    for (const bad of [
      { model_url: missing },
      { icon_url: 'data:image/svg+xml;base64,PHN2Zz4=' },
      { icon_url: `data:image/png;base64,${'A'.repeat(400_000)}` },
      { icon_url: 'https://example.com/a.png' },
    ])
      await http().post('/api/admin/catalog-items').send({ ...item, ...bad }).expect(400);
    const { body: up } = await http()
      .post('/api/admin/models')
      .send({ data: glb().toString('base64') })
      .expect(201);
    await http()
      .post('/api/admin/catalog-items')
      .send({ ...item, category: 'door', width: 90, height: 210, model_url: up.model_url })
      .expect(400);
    await prisma.user.updateMany({ data: { role: 'user' } });
    await http().post('/api/admin/models').send({ data: glb().toString('base64') }).expect(403);
  });

  it('закрита для звичайних користувачів і гостей', async () => {
    await prisma.user.updateMany({ data: { role: 'user' } });
    for (const [path, data, id] of [
      ['catalog-items', item, 'sofa'],
      ['materials', material, 'laminate'],
    ] as const) {
      const url = `/api/admin/${path}`;
      await http().post(url).send(data).expect(403);
      await http().put(`${url}/${id}`).send(data).expect(403);
      await http().delete(`${url}/${id}`).expect(403);
      await anonymous().post(url).send(data).expect(401);
      await anonymous().put(`${url}/${id}`).send(data).expect(401);
      await anonymous().delete(`${url}/${id}`).expect(401);
    }
  });
});

describe('керування користувачами', () => {
  const OTHER = { name: 'Іван', email: 'ivan@example.com', password: 'other-pass-1' };
  let other: ReturnType<typeof request.agent>;
  let otherId: string;
  beforeEach(async () => {
    await prisma.user.update({
      where: { email: ME.email },
      data: { role: 'admin' },
    });
    other = request.agent(app.getHttpServer());
    otherId = (await other.post('/api/auth/register').send(OTHER).expect(201))
      .body.user.id;
    await other.post('/api/projects').send(validProject()).expect(201);
  });

  it('показує список із пошуком і кількістю проєктів, без хешу', async () => {
    const all = (await http().get('/api/admin/users').expect(200)).body;
    expect(all.map((u: any) => u.email)).toEqual([OTHER.email, ME.email]);
    expect(all[0]).toMatchObject({ name: 'Іван', role: 'user', blocked: false, projects: 1 });
    expect(all[0]).not.toHaveProperty('password_hash');
    const found = (await http().get('/api/admin/users?q=IVAN').expect(200)).body;
    expect(found.map((u: any) => u.id)).toEqual([otherId]);
    expect((await http().get('/api/admin/users?q=нікого').expect(200)).body).toEqual([]);
  });

  it('дає й забирає права адміністратора', async () => {
    const res = await http()
      .patch(`/api/admin/users/${otherId}`)
      .send({ role: 'admin' })
      .expect(200);
    expect(res.body.role).toBe('admin');
    await other.get('/api/admin/users').expect(200);
    await http().patch(`/api/admin/users/${otherId}`).send({ role: 'user' }).expect(200);
    await other.get('/api/admin/users').expect(403);
  });

  it('блокування завершує сеанси й не дає увійти, розблокування повертає доступ', async () => {
    await http().patch(`/api/admin/users/${otherId}`).send({ blocked: true }).expect(200);
    await other.get('/api/projects').expect(401);
    const login = { email: OTHER.email, password: OTHER.password };
    const res = await anonymous().post('/api/auth/login').send(login).expect(403);
    expect(res.body.message).toMatch(/заблоковано/);
    // З хибним паролем відповідь та сама, що й для всіх.
    await anonymous()
      .post('/api/auth/login')
      .send({ ...login, password: 'wrong-pass-1' })
      .expect(401);
    await http().patch(`/api/admin/users/${otherId}`).send({ blocked: false }).expect(200);
    await anonymous().post('/api/auth/login').send(login).expect(200);
  });

  it('видаляє акаунт разом із проєктами', async () => {
    await http().delete(`/api/admin/users/${otherId}`).expect(204);
    expect(await prisma.project.count({ where: { user_id: otherId } })).toBe(0);
    await http().delete(`/api/admin/users/${otherId}`).expect(404);
    await http().patch(`/api/admin/users/${otherId}`).send({ blocked: true }).expect(404);
  });

  it('не дає змінити чи видалити свій акаунт і перевіряє дані', async () => {
    const myId = (await http().get('/api/auth/me')).body.user.id;
    await http().patch(`/api/admin/users/${myId}`).send({ role: 'user' }).expect(400);
    await http().patch(`/api/admin/users/${myId}`).send({ blocked: true }).expect(400);
    await http().delete(`/api/admin/users/${myId}`).expect(400);
    for (const bad of [{}, { role: 'owner' }, { blocked: 'так' }, { name: 'X' }, []])
      await http().patch(`/api/admin/users/${otherId}`).send(bad).expect(400);
  });

  it('закрите для звичайних користувачів і гостей', async () => {
    await other.get('/api/admin/users').expect(403);
    await other.patch(`/api/admin/users/${otherId}`).send({ role: 'admin' }).expect(403);
    await other.delete(`/api/admin/users/${otherId}`).expect(403);
    await anonymous().get('/api/admin/users').expect(401);
  });
});
