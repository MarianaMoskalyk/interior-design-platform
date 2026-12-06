import type { ProjectInput } from './project-input.js';

// До появи кількох кімнат (версія 1) проєкт був одним прямокутником,
// а стіни мали назви. Такі проєкти перетворюємо під час читання.
export const FIRST_ROOM = 'main';
const EDGES = { north: 0, east: 1, south: 2, west: 3 } as const;

type Scene = ProjectInput['scene_data'];
interface OldScene {
  version: 1;
  objects: Scene['objects'];
  openings: (Omit<Scene['openings'][number], 'roomId' | 'edge'> & {
    wall: keyof typeof EDGES;
  })[];
  colors: Scene['rooms'][number]['colors'];
}

/** Сцена другої версії. Пошкоджені дані повертаємо як є: їх виявить редактор. */
export function upgradeScene(
  raw: unknown,
  size: { length: number; width: number; height: number },
): Scene {
  const old = raw as OldScene;
  if (old?.version !== 1 || !Array.isArray(old.openings)) return raw as Scene;
  const L = Math.round(size.length * 1000) / 10;
  const W = Math.round(size.width * 1000) / 10;
  return {
    version: 2,
    rooms: [
      {
        id: FIRST_ROOM,
        name: 'Кімната',
        height: size.height,
        points: [
          { x: 0, y: 0 },
          { x: L, y: 0 },
          { x: L, y: W },
          { x: 0, y: W },
        ],
        colors: old.colors,
        work: undefined,
      },
    ],
    objects: old.objects,
    openings: old.openings.map(({ wall, ...o }) => ({
      ...o,
      roomId: FIRST_ROOM,
      edge: EDGES[wall],
      // Нижню й ліву стіни тепер відлічуємо з іншого кінця.
      offset:
        wall === 'south'
          ? Math.round((L - o.offset) * 10) / 10
          : wall === 'west'
            ? Math.round((W - o.offset) * 10) / 10
            : o.offset,
    })),
  };
}
