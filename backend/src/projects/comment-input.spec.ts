import { describe, expect, it } from 'vitest';
import { parseComment, parseResolved } from './comment-input.js';

describe('коментар', () => {
  it('прибирає зайві пробіли й керівні символи', () => {
    expect(
      parseComment({ author: ' Іван\n Петрович ', text: 'a\u0007b  \n\n\n\nc' }),
    ).toEqual({ author: 'Іван Петрович', text: 'a b \n\nc', room_id: null });
  });

  it('відкидає порожнє, задовге й зайве', () => {
    for (const bad of [
      null,
      [],
      { author: 'Я' },
      { author: ' ', text: 'x' },
      { author: 'Я', text: 'x', room_id: 'a b' },
      { author: 'Я', text: 'x', extra: 1 },
    ])
      expect(() => parseComment(bad)).toThrow();
  });

  it('позначка «враховано» — лише булеве', () => {
    expect(parseResolved({ resolved: true })).toBe(true);
    expect(() => parseResolved({ resolved: 1 })).toThrow();
    expect(() => parseResolved({ resolved: true, x: 1 })).toThrow();
  });
});
