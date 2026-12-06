-- Арки й портал для вже заповненої бази. Порожню базу заповнить seed.
INSERT INTO "catalog_items" ("id", "name", "category", "width", "depth", "height", "model_url")
SELECT v.* FROM (VALUES
    ('arch-round', 'Арка кругла', 'opening'::"catalog_category", 100.0, 10.0, 230.0, 'procedural://arch-round'),
    ('arch-pointed', 'Арка стрілчаста', 'opening'::"catalog_category", 100.0, 10.0, 240.0, 'procedural://arch-pointed'),
    ('arch-portal', 'Портал', 'opening'::"catalog_category", 120.0, 10.0, 220.0, 'procedural://arch-portal')
) AS v("id", "name", "category", "width", "depth", "height", "model_url")
WHERE EXISTS (SELECT 1 FROM "catalog_items")
ON CONFLICT ("id") DO NOTHING;
