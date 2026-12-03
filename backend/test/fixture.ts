export const validProject = () => ({
  name: 'Вітальня',
  room_length: 6,
  room_width: 4.5,
  room_height: 2.7,
  scene_data: {
    version: 1,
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
        wall: 'east',
        offset: 350,
        width: 90,
        height: 210,
        sill: 0,
        flip: false,
      },
    ],
    colors: { floor: '#c9a479', wall: '#f1ece2', ceiling: '#fafafa' },
  },
  materials: [
    { surface_type: 'floor', material_id: 'laminate', custom_price: 900.5 },
    { surface_type: 'wall', material_id: 'wall-paint', custom_price: null },
  ],
});
