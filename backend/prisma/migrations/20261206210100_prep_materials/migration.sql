-- Ґрунтовки й шпаклівки для вже заповненої бази. Порожню базу заповнить seed.
-- Покриття — на один шар.
INSERT INTO "materials" ("id", "name", "surface_type", "unit", "coverage_per_unit", "price_per_unit", "texture_url")
SELECT v.* FROM (VALUES
    ('primer-deep', 'Ґрунтовка глибокого проникнення', 'primer'::"surface_type", 'liter'::"material_unit", 10.0, 58.0, 'procedural://plain?colors=e9e7e1'),
    ('primer-contact', 'Ґрунтовка адгезійна (бетонконтакт)', 'primer'::"surface_type", 'liter'::"material_unit", 4.0, 95.0, 'procedural://plain?colors=efcdc6'),
    ('putty-start', 'Шпаклівка стартова, мішок 25 кг', 'putty'::"surface_type", 'pack'::"material_unit", 12.0, 330.0, 'procedural://plain?colors=dcd9d2'),
    ('putty-finish', 'Шпаклівка фінішна, мішок 20 кг', 'putty'::"surface_type", 'pack'::"material_unit", 20.0, 430.0, 'procedural://plain?colors=f4f3ef')
) AS v("id", "name", "surface_type", "unit", "coverage_per_unit", "price_per_unit", "texture_url")
WHERE EXISTS (SELECT 1 FROM "materials")
ON CONFLICT ("id") DO NOTHING;
