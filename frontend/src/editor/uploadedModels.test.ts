import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { flatten, uploadedId } from "./uploadedModels";

describe("завантажені моделі", () => {
  it("впізнає посилання на модель", () => {
    const id = "12345678-1234-1234-1234-123456789abc";
    expect(uploadedId(`model://${id}`)).toBe(id);
    expect(uploadedId("procedural://sofa")).toBeNull();
    expect(uploadedId(null)).toBeNull();
  });

  it("зводить сцену до однієї геометрії в коробці 1×1×1", () => {
    const root = new THREE.Group();
    const seat = new THREE.Mesh(
      new THREE.BoxGeometry(2, 0.5, 1),
      new THREE.MeshStandardMaterial({ color: "#ff0000" }),
    );
    seat.position.set(5, 3, 0); // модель стоїть не в нулі
    const back = new THREE.Mesh(
      new THREE.BoxGeometry(2, 1, 0.2),
      new THREE.MeshStandardMaterial({ color: "#0000ff" }),
    );
    back.position.set(5, 3.75, -0.4);
    root.add(seat, back);

    const g = flatten(root)!;
    g.computeBoundingBox();
    const box = g.boundingBox!;
    expect(box.min.y).toBeCloseTo(0);
    expect(box.max.y).toBeCloseTo(1);
    expect(box.min.x).toBeCloseTo(-0.5);
    expect(box.max.x).toBeCloseTo(0.5);
    expect(box.min.z).toBeCloseTo(-0.5);
    expect(box.max.z).toBeCloseTo(0.5);
    // Кольори матеріалів перейшли у вершини.
    const colors = g.getAttribute("color");
    const reds = new Set<number>();
    for (let i = 0; i < colors.count; i++) reds.add(Math.round(colors.getX(i)));
    expect([...reds].sort()).toEqual([0, 1]);
  });

  it("порожня сцена — не модель", () => {
    expect(flatten(new THREE.Group())).toBeNull();
  });
});
