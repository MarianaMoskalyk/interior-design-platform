-- Картина й штори для вже заповненої бази. Порожню базу заповнить seed.
INSERT INTO "catalog_items" ("id", "name", "category", "width", "depth", "height", "model_url")
SELECT v.* FROM (VALUES
    ('painting', 'Картина', 'decor'::"catalog_category", 90.0, 4.0, 60.0, 'procedural://painting'),
    ('curtains', 'Штори', 'decor'::"catalog_category", 200.0, 15.0, 250.0, 'procedural://curtains')
) AS v("id", "name", "category", "width", "depth", "height", "model_url")
WHERE EXISTS (SELECT 1 FROM "catalog_items")
ON CONFLICT ("id") DO NOTHING;
