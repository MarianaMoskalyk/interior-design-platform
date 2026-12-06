-- Покрівельні матеріали для вже заповненої бази. Порожню базу заповнить seed.
INSERT INTO "materials" ("id", "name", "surface_type", "unit", "coverage_per_unit", "price_per_unit", "texture_url")
SELECT v.* FROM (VALUES
    ('roof-metal', 'Металочерепиця', 'roof'::"surface_type", 'm2'::"material_unit", 1.0, 380.0, 'procedural://tile?colors=7a2e2a,4a4f57,5b3a29'),
    ('roof-shingle', 'Бітумна черепиця, упаковка 3 м²', 'roof'::"surface_type", 'pack'::"material_unit", 3.0, 690.0, 'procedural://tile?colors=6b4b3a,3f4a55,7c3b33'),
    ('roof-membrane', 'Покрівельна мембрана ПВХ', 'roof'::"surface_type", 'm2'::"material_unit", 1.0, 290.0, 'procedural://plain?colors=9aa0a6,d9dcdf')
) AS v("id", "name", "surface_type", "unit", "coverage_per_unit", "price_per_unit", "texture_url")
WHERE EXISTS (SELECT 1 FROM "materials")
ON CONFLICT ("id") DO NOTHING;
