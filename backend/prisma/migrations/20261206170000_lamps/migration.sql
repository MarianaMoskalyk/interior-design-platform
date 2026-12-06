-- Люстра й бра для вже заповненої бази. Порожню базу заповнить seed.
INSERT INTO "catalog_items" ("id", "name", "category", "width", "depth", "height", "model_url")
SELECT v.* FROM (VALUES
    ('ceiling-lamp', 'Люстра', 'decor'::"catalog_category", 60.0, 60.0, 50.0, 'procedural://ceiling-lamp'),
    ('wall-lamp', 'Бра', 'decor'::"catalog_category", 25.0, 20.0, 30.0, 'procedural://wall-lamp')
) AS v("id", "name", "category", "width", "depth", "height", "model_url")
WHERE EXISTS (SELECT 1 FROM "catalog_items")
ON CONFLICT ("id") DO NOTHING;
