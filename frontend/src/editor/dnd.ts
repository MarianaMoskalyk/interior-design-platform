import { catalog } from "../store/catalog";
import type { CatalogItem } from "./catalogData";

const TYPE = "application/x-roomplan-item";

export const startItemDrag = (e: React.DragEvent, item: CatalogItem) => {
  e.dataTransfer.setData(TYPE, item.id);
  e.dataTransfer.effectAllowed = "copy";
};

export const allowItemDrop = (e: React.DragEvent) => {
  if (!e.dataTransfer.types.includes(TYPE)) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = "copy";
};

export const droppedItem = (e: React.DragEvent): CatalogItem | undefined => {
  const id = e.dataTransfer.getData(TYPE);
  return [...catalog.objects, ...catalog.openings].find((o) => o.id === id);
};
