-- Нові елементи каталогу для вже заповненої бази. Порожню базу
-- заповнить seed разом з ними, тому тут її не чіпаємо.
INSERT INTO "catalog_items" ("id", "name", "category", "width", "depth", "height", "model_url")
SELECT v.* FROM (VALUES
    ('opening-single', 'Отвір у стіні', 'opening'::"catalog_category", 90.0, 10.0, 210.0, 'procedural://opening-single'),
    ('opening-wide', 'Широкий прохід', 'opening'::"catalog_category", 160.0, 10.0, 220.0, 'procedural://opening-wide')
) AS v("id", "name", "category", "width", "depth", "height", "model_url")
WHERE EXISTS (SELECT 1 FROM "catalog_items")
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "materials" ("id", "name", "surface_type", "unit", "coverage_per_unit", "price_per_unit", "texture_url")
SELECT v.* FROM (VALUES
    ('baseboard-mdf', 'Плінтус МДФ', 'baseboard'::"surface_type", 'piece'::"material_unit", 2.5, 185.0, 'procedural://plain?colors=ffffff,e9e4da,8a6a4c'),
    ('baseboard-pvc', 'Плінтус ПВХ', 'baseboard'::"surface_type", 'piece'::"material_unit", 2.5, 95.0, 'procedural://plain?colors=f5f5f5,c9b08f,6f6a64')
) AS v("id", "name", "surface_type", "unit", "coverage_per_unit", "price_per_unit", "texture_url")
WHERE EXISTS (SELECT 1 FROM "materials")
ON CONFLICT ("id") DO NOTHING;
