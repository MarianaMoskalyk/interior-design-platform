// Початковий каталог. Моделі й текстури малює редактор, тому адреси мають
// вигляд procedural://<назва>?colors=<варіанти>.
type Category = 'furniture' | 'door' | 'window' | 'decor' | 'opening';
type Surface = 'floor' | 'wall' | 'tile' | 'ceiling' | 'baseboard' | 'primer' | 'putty' | 'roof';
type Unit = 'm2' | 'roll' | 'liter' | 'pack' | 'piece';

const item = (
  id: string,
  name: string,
  category: Category,
  width: number,
  depth: number,
  height: number,
) => ({ id, name, category, width, depth, height, model_url: `procedural://${id}` });

export const CATALOG_ITEMS = [
  item('sofa', 'Диван', 'furniture', 180, 90, 80),
  item('armchair', 'Крісло', 'furniture', 75, 80, 85),
  item('coffee-table', 'Журнальний стіл', 'furniture', 100, 50, 40),
  item('tv-stand', 'Тумба під ТВ', 'furniture', 140, 40, 50),
  item('bed', 'Ліжко', 'furniture', 160, 200, 60),
  item('wardrobe', 'Шафа', 'furniture', 120, 60, 200),
  item('nightstand', 'Приліжкова тумба', 'furniture', 45, 40, 50),
  item('dresser', 'Комод', 'furniture', 100, 45, 85),
  item('dining-table', 'Обідній стіл', 'furniture', 140, 80, 75),
  item('chair', 'Стілець', 'furniture', 45, 50, 90),
  item('kitchen', 'Кухонний гарнітур', 'furniture', 240, 60, 90),
  item('bar-stool', 'Барний стілець', 'furniture', 40, 40, 105),
  item('bookshelf', 'Книжкова полиця', 'furniture', 80, 30, 180),
  item('floor-lamp', 'Торшер', 'decor', 40, 40, 160),
  item('ceiling-lamp', 'Люстра', 'decor', 60, 60, 50),
  item('wall-lamp', 'Бра', 'decor', 25, 20, 30),
  item('plant', 'Рослина', 'decor', 50, 50, 120),
  item('rug', 'Килим', 'decor', 200, 140, 2),
  item('painting', 'Картина', 'decor', 90, 4, 60),
  item('curtains', 'Штори', 'decor', 200, 15, 250),
  item('door-single', 'Двері одинарні', 'door', 90, 10, 210),
  item('door-double', 'Двері подвійні', 'door', 140, 10, 210),
  item('window-single', 'Вікно', 'window', 120, 10, 140),
  item('window-wide', 'Вікно широке', 'window', 180, 10, 140),
  item('opening-single', 'Отвір у стіні', 'opening', 90, 10, 210),
  item('opening-wide', 'Широкий прохід', 'opening', 160, 10, 220),
  item('kitchen-base', 'Тумба кухонна', 'furniture', 60, 60, 85),
  item('kitchen-wall', 'Шафа навісна', 'furniture', 60, 35, 70),
  item('kitchen-sink', 'Мийка з тумбою', 'furniture', 80, 60, 85),
  item('stove', 'Плита', 'furniture', 60, 60, 85),
  item('fridge', 'Холодильник', 'furniture', 60, 65, 185),
  item('bathtub', 'Ванна', 'furniture', 170, 75, 55),
  item('shower', 'Душова кабіна', 'furniture', 90, 90, 210),
  item('toilet', 'Унітаз', 'furniture', 38, 65, 75),
  item('washbasin', 'Умивальник з тумбою', 'furniture', 60, 45, 85),
  item('washer', 'Пральна машина', 'furniture', 60, 55, 85),
  item('boiler', 'Бойлер', 'furniture', 45, 45, 80),
  item('socket', 'Розетка', 'decor', 8, 4, 8),
  item('socket-double', 'Розетка подвійна', 'decor', 15, 4, 8),
  item('switch', 'Вимикач', 'decor', 8, 4, 8),
  item('arch-round', 'Арка кругла', 'opening', 100, 10, 230),
  item('arch-pointed', 'Арка стрілчаста', 'opening', 100, 10, 240),
  item('arch-portal', 'Портал', 'opening', 120, 10, 220),
];

const material = (
  id: string,
  name: string,
  surface_type: Surface,
  unit: Unit,
  coverage_per_unit: number,
  price_per_unit: number | null,
  pattern: string,
  colors: string,
) => ({
  id,
  name,
  surface_type,
  unit,
  coverage_per_unit,
  price_per_unit,
  texture_url: `procedural://${pattern}?colors=${colors}`,
});

// Ціни, грн за одиницю, — середні роздрібні в Україні на кінець 2026 року
// (Епіцентр, Rozetka, Prom, Agromat, сайти виробників). Адміністратор
// змінює їх у розділі «Матеріали», а в проєкті можна задати власну ціну.
export const MATERIALS = [
  material('laminate', 'Ламінат', 'floor', 'pack', 2.2, 1190, 'planks', 'c9a479,a77f58,d8c4a6,8d8378'),
  material('parquet', 'Паркет дубовий', 'floor', 'm2', 1, 2200, 'parquet', 'b07f4f,8a5f3c,cfa776'),
  material('floor-tile', 'Керамограніт', 'floor', 'm2', 1, 720, 'tile', 'a9adb3,d8d4cc,6b6e75'),
  material('carpet', 'Ковролін', 'floor', 'm2', 1, 420, 'carpet', 'bfc3cb,b9a88f,8b93a8'),
  material('microcement', 'Мікроцемент', 'floor', 'm2', 1, null, 'concrete', 'b5b3ae,8f8e8b'),
  material('wall-paint', 'Фарба для стін', 'wall', 'liter', 10, 310, 'plain', 'f1ece2,ffffff,cfd8d2,d5cfe8,e9d3c4'),
  material('wallpaper', 'Шпалери флізелінові', 'wall', 'roll', 10, 480, 'wallpaper', 'd8cfe6,e6dccb,c8d6d0'),
  material('wall-tile', 'Плитка керамічна', 'wall', 'm2', 1, 540, 'tile', 'e4eaec,c3d3d6,e9dfd2'),
  material('ceiling-paint', 'Фарба для стелі', 'ceiling', 'liter', 10, 285, 'plain', 'fafafa,f3efe6'),
  material('ceiling-panel', 'Стельові плити', 'ceiling', 'pack', 2, 260, 'tile', 'f0f0f0,e5e2db'),
  // У плінтуса покриття — довжина однієї планки в метрах.
  material('baseboard-mdf', 'Плінтус МДФ', 'baseboard', 'piece', 2.4, 270, 'plain', 'ffffff,e9e4da,8a6a4c'),
  material('baseboard-pvc', 'Плінтус ПВХ', 'baseboard', 'piece', 2.5, 95, 'plain', 'f5f5f5,c9b08f,6f6a64'),
  // Підготовка під оздоблення: покриття — на один шар.
  material('primer-deep', 'Ґрунтовка глибокого проникнення', 'primer', 'liter', 10, 60, 'plain', 'e9e7e1'),
  material('primer-contact', 'Ґрунтовка адгезійна (бетонконтакт)', 'primer', 'liter', 4, 95, 'plain', 'efcdc6'),
  material('putty-start', 'Шпаклівка стартова, мішок 25 кг', 'putty', 'pack', 12, 330, 'plain', 'dcd9d2'),
  material('putty-finish', 'Шпаклівка фінішна, мішок 20 кг', 'putty', 'pack', 20, 430, 'plain', 'f4f3ef'),
  // Покрівля даху.
  material('tile-wall', 'Плитка настінна 20×30', 'tile', 'm2', 1, 480, 'tile', 'eef1f2,d9e4e8,efe6da'),
  material('tile-metro', 'Плитка «кабанчик» 10×20', 'tile', 'm2', 1, 620, 'tile', 'f7f7f5,cfd9d4,2f3a45'),
  material('tile-mosaic', 'Мозаїка скляна', 'tile', 'm2', 1, 1150, 'tile', '7fb0c2,d6c8b4,9aa5a0'),
  material('roof-metal', 'Металочерепиця', 'roof', 'm2', 1, 390, 'tile', '7a2e2a,4a4f57,5b3a29'),
  material('roof-shingle', 'Бітумна черепиця, упаковка 3 м²', 'roof', 'pack', 3, 1050, 'tile', '6b4b3a,3f4a55,7c3b33'),
  material('roof-membrane', 'Покрівельна мембрана ПВХ', 'roof', 'm2', 1, 290, 'plain', '9aa0a6,d9dcdf'),
];
