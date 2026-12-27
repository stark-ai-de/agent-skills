import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const isTrim = (piece: T.Object3D): piece is T.Mesh<T.BufferGeometry, T.Material> =>
  piece instanceof T.Mesh &&
  piece.material instanceof T.Material &&
  piece.geometry instanceof T.BufferGeometry;

// Only the rigid trim shares a transform. Plates, sprites and orbit arcs animate separately.
export const batchTrim = (trim: T.Group): void => {
  const batches = new Map<T.Material, T.BufferGeometry[]>();

  for (const piece of trim.children) {
    if (!isTrim(piece)) {
      throw new TypeError("Trim requires single-material meshes");
    }

    const { material, geometry } = piece;

    piece.updateMatrix();
    geometry.applyMatrix4(piece.matrix);
    const group = batches.get(material) ?? [];
    group.push(geometry);
    batches.set(material, group);
  }

  trim.clear();

  for (const [material, group] of batches) {
    const merged = mergeGeometries(group);
    trim.add(new T.Mesh(merged, material));

    for (const geometry of group) {
      geometry.dispose();
    }
  }
};
