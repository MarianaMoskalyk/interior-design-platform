-- Розетки й вимикачі для вже заповненої бази. Порожню базу заповнить seed.
INSERT INTO "catalog_items" ("id", "name", "category", "width", "depth", "height", "model_url")
SELECT v.* FROM (VALUES
    ('socket', 'Розетка', 'decor'::"catalog_category", 8.0, 4.0, 8.0, 'procedural://socket'),
    ('socket-double', 'Розетка подвійна', 'decor'::"catalog_category", 15.0, 4.0, 8.0, 'procedural://socket-double'),
    ('switch', 'Вимикач', 'decor'::"catalog_category", 8.0, 4.0, 8.0, 'procedural://switch')
) AS v("id", "name", "category", "width", "depth", "height", "model_url")
WHERE EXISTS (SELECT 1 FROM "catalog_items")
ON CONFLICT ("id") DO NOTHING;
