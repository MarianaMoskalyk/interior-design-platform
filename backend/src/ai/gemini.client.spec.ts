import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GeminiClient } from './gemini.client.js';

const client = new GeminiClient();
const reply = (status: number, body: unknown = {}) =>
  vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json(body, { status }),
  );

beforeEach(() => {
  vi.stubEnv('GEMINI_API_KEY', 'test-key');
  vi.stubEnv('GEMINI_MODEL', 'test-model');
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('GeminiClient', () => {
  it('повертає текст без роздумів моделі, ключ — лише в заголовку', async () => {
    const f = reply(200, {
      candidates: [
        {
          content: {
            parts: [
              { text: 'думка', thought: true },
              { text: 'Порада ' },
              { text: 'ось' },
            ],
          },
        },
      ],
    });
    vi.stubGlobal('fetch', f);
    expect(await client.ask('s', 'p')).toBe('Порада ось');
    const [url, init] = f.mock.calls[0];
    expect(url).toContain('/models/test-model:generateContent');
    expect(url).not.toContain('test-key');
    expect(init.body).not.toContain('test-key');
    expect(init.headers).toMatchObject({ 'x-goog-api-key': 'test-key' });
  });

  it('без ключа не звертається до мережі', async () => {
    expect(client.isConfigured()).toBe(true);
    vi.stubEnv('GEMINI_API_KEY', ' ');
    expect(client.isConfigured()).toBe(false);
    const f = reply(200);
    vi.stubGlobal('fetch', f);
    await expect(client.ask('s', 'p')).rejects.toThrow('не налаштовано');
    expect(f).not.toHaveBeenCalled();
  });

  it.each([
    [429, 'ліміт'],
    [403, 'налаштовано неправильно'],
    [500, 'недоступний'],
    [200, 'не зміг відповісти'],
  ])('код %i без відповіді', async (status, text) => {
    vi.stubGlobal('fetch', reply(status));
    await expect(client.ask('s', 'p')).rejects.toThrow(text);
  });

  it.each([
    ['TimeoutError', 'вчасно'],
    ['TypeError', 'недоступний'],
  ])('збій мережі %s', async (name, text) => {
    vi.stubGlobal('fetch', async () => {
      throw Object.assign(new Error('test-key'), { name });
    });
    await expect(client.ask('s', 'p')).rejects.toThrow(text);
  });
});
