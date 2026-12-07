-- Плитка, кухня й ванна для вже заповненої бази. Порожню базу заповнить seed.
INSERT INTO "materials" ("id", "name", "surface_type", "unit", "coverage_per_unit", "price_per_unit", "texture_url")
SELECT v.* FROM (VALUES
    ('tile-wall', 'Плитка настінна 20×30', 'tile'::"surface_type", 'm2'::"material_unit", 1.0, 480.0, 'procedural://tile?colors=eef1f2,d9e4e8,efe6da'),
    ('tile-metro', 'Плитка «кабанчик» 10×20', 'tile'::"surface_type", 'm2'::"material_unit", 1.0, 620.0, 'procedural://tile?colors=f7f7f5,cfd9d4,2f3a45'),
    ('tile-mosaic', 'Мозаїка скляна', 'tile'::"surface_type", 'm2'::"material_unit", 1.0, 1150.0, 'procedural://tile?colors=7fb0c2,d6c8b4,9aa5a0')
) AS v("id", "name", "surface_type", "unit", "coverage_per_unit", "price_per_unit", "texture_url")
WHERE EXISTS (SELECT 1 FROM "materials")
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "catalog_items" ("id", "name", "category", "width", "depth", "height", "model_url")
SELECT v.* FROM (VALUES
    ('kitchen-base', 'Тумба кухонна', 'furniture'::"catalog_category", 60.0, 60.0, 85.0, 'procedural://kitchen-base'),
    ('kitchen-wall', 'Шафа навісна', 'furniture'::"catalog_category", 60.0, 35.0, 70.0, 'procedural://kitchen-wall'),
    ('kitchen-sink', 'Мийка з тумбою', 'furniture'::"catalog_category", 80.0, 60.0, 85.0, 'procedural://kitchen-sink'),
    ('stove', 'Плита', 'furniture'::"catalog_category", 60.0, 60.0, 85.0, 'procedural://stove'),
    ('fridge', 'Холодильник', 'furniture'::"catalog_category", 60.0, 65.0, 185.0, 'procedural://fridge'),
    ('bathtub', 'Ванна', 'furniture'::"catalog_category", 170.0, 75.0, 55.0, 'procedural://bathtub'),
    ('shower', 'Душова кабіна', 'furniture'::"catalog_category", 90.0, 90.0, 210.0, 'procedural://shower'),
    ('toilet', 'Унітаз', 'furniture'::"catalog_category", 38.0, 65.0, 75.0, 'procedural://toilet'),
    ('washbasin', 'Умивальник з тумбою', 'furniture'::"catalog_category", 60.0, 45.0, 85.0, 'procedural://washbasin'),
    ('washer', 'Пральна машина', 'furniture'::"catalog_category", 60.0, 55.0, 85.0, 'procedural://washer'),
    ('boiler', 'Бойлер', 'furniture'::"catalog_category", 45.0, 45.0, 80.0, 'procedural://boiler')
) AS v("id", "name", "category", "width", "depth", "height", "model_url")
WHERE EXISTS (SELECT 1 FROM "catalog_items")
ON CONFLICT ("id") DO NOTHING;
