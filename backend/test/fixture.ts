export const validProject = () => ({
  name: 'Вітальня',
  room_length: 6,
  room_width: 4.5,
  room_height: 2.7,
  scene_data: {
    version: 2,
    rooms: [
      {
        id: 'main',
        name: 'Вітальня',
        height: 2.7,
        points: [
          { x: 0, y: 0 },
          { x: 600, y: 0 },
          { x: 600, y: 450 },
          { x: 0, y: 450 },
        ],
        colors: { floor: '#c9a479', wall: '#f1ece2', ceiling: '#fafafa' },
      },
    ],
    objects: [
      {
        id: 'o1',
        itemId: 'sofa',
        name: 'Диван',
        x: 300,
        y: 70,
        rotation: 0,
        width: 180,
        depth: 90,
        height: 80,
      },
    ],
    openings: [
      {
        id: 'd1',
        itemId: 'door-single',
        name: 'Двері',
        kind: 'door',
        roomId: 'main',
        edge: 1,
        offset: 350,
        width: 90,
        height: 210,
        sill: 0,
        flip: false,
      },
    ],
  },
  materials: [
    { room_id: 'main', surface_type: 'floor', material_id: 'laminate', custom_price: 900.5 },
    { room_id: 'main', surface_type: 'wall', material_id: 'wall-paint', custom_price: null },
  ],
});

/** Проєкт, збережений до появи кількох кімнат. */
export const oldScene = () => ({
  version: 1,
  objects: validProject().scene_data.objects,
  openings: [
    { ...opening('d1'), wall: 'east', offset: 350 },
    { ...opening('d2'), wall: 'south', offset: 100 },
    { ...opening('d3'), wall: 'west', offset: 120 },
  ],
  colors: { floor: '#c9a479', wall: '#f1ece2', ceiling: '#fafafa' },
});

const opening = (id: string) => ({
  id,
  itemId: 'door-single',
  name: 'Двері',
  kind: 'door',
  width: 90,
  height: 210,
  sill: 0,
  flip: false,
});
