-- Матеріали тепер належать кімнаті. Наявні записи стають матеріалами кімнати main.
ALTER TABLE "project_materials" ADD COLUMN "room_id" VARCHAR(64) NOT NULL DEFAULT 'main';

DROP INDEX "project_materials_project_id_surface_type_key";

CREATE UNIQUE INDEX "project_materials_project_id_room_id_surface_type_key" ON "project_materials"("project_id", "room_id", "surface_type");
