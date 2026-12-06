import type {
  CatalogItem,
  Material,
  ObjectGroup,
  SurfaceType,
} from "../editor/catalogData";

export type ItemFilter = ObjectGroup | "door" | "window" | "opening" | "all";
export type MaterialFilter = SurfaceType | "all";

const has = (name: string, query: string) =>
  name
    .toLocaleLowerCase("uk")
    .includes(query.trim().toLocaleLowerCase("uk"));

export const filterItems = (
  items: CatalogItem[],
  query: string,
  filter: ItemFilter,
) =>
  items.filter(
    (i) =>
      has(i.name, query) &&
      (filter === "all" || i.group === filter || i.category === filter),
  );

export const filterMaterials = (
  materials: Material[],
  query: string,
  filter: MaterialFilter,
) =>
  materials.filter(
    (m) => has(m.name, query) && (filter === "all" || m.surface_type === filter),
  );
