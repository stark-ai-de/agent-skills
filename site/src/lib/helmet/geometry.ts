import * as T from "three";
import type { Point, Plate } from "./plates";

// Closed, double-sided folded plates. Outline and inset are expressed in local coordinates.
export const fold = ([, ridge, inset, outline]: Plate, side: number): T.BufferGeometry => {
  const vertices: number[] = [];
  const colors: number[] = [];
  const mirror = ([x, y, z]: Point): Point => [x * side, y, z];
  const inside = ([x, y, z]: Point): Point => mirror([x + inset[0], y + inset[1], z + inset[2]]);

  const face = (a: Point, b: Point, c: Point, tint: number) => {
    vertices.push(...a, ...b, ...c);

    for (let i = 0; i < 3; i += 1) {
      colors.push(tint, tint, tint);
    }
  };

  const inner = outline.map(inside);
  const points = outline.map(mirror);

  for (const [i, p] of points.entries()) {
    const j = (i + 1) % points.length;

    face(p, points[j], mirror(ridge), 1);
    face(p, inner[i], inner[j], 0.36);
    face(p, inner[j], points[j], 0.36);
    face(inner[i], inside(ridge), inner[j], 0.28);
  }

  const mesh = new T.BufferGeometry();
  mesh.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  mesh.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  mesh.computeVertexNormals();

  return mesh;
};

export const rail = (a: Point, b: Point, r: number, material: T.Material): T.Mesh => {
  const start = new T.Vector3(...a);
  const end = new T.Vector3(...b);
  const direction = end.clone().sub(start);
  const mesh = new T.Mesh(new T.CylinderGeometry(r, r, direction.length(), 8), material);
  mesh.position.copy(start.lerp(end, 0.5));
  mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), direction.normalize());

  return mesh;
};

export const emitter = (): T.SpriteMaterial => {
  const glowMap = document.createElement("canvas");
  glowMap.width = 128;
  glowMap.height = 128;
  const ctx = glowMap.getContext("2d");

  if (!ctx) {
    throw new Error("Missing 2D context");
  }

  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);

  for (const [t, a] of [
    [0, 1],
    [0.13, 0.48],
    [0.36, 0.075],
    [1, 0],
  ]) {
    gradient.addColorStop(t, `rgba(255,255,255,${a})`);
  }

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);

  return new T.SpriteMaterial({
    map: new T.CanvasTexture(glowMap),
    color: 0x00_ce_ff,
    blending: T.AdditiveBlending,
    opacity: 0.32,
    transparent: true,
    depthWrite: false,
  });
};

// The low-poly silhouette changes topology, not just shading.
export const coarse = (
  part: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>,
  lines: T.LineBasicMaterial,
): T.Mesh => {
  let g = part.geometry;

  if (g instanceof T.SphereGeometry) {
    g = new T.SphereGeometry(1, 9, 7);
  }

  if (g instanceof T.CylinderGeometry) {
    const { radiusTop, radiusBottom, height } = g.parameters;
    g = new T.CylinderGeometry(radiusTop, radiusBottom, height, 8);
  }

  const material = part.material.clone();
  material.flatShading = true;
  material.roughness = 0.51;
  material.metalness = 0.32;
  material.color.lerp(new T.Color(0x14_60_89), 0.29);
  const shell = new T.Mesh(g, material);
  shell.position.copy(part.position);
  shell.quaternion.copy(part.quaternion);
  shell.scale.copy(part.scale);

  if (!(g instanceof T.CylinderGeometry)) {
    const wire = new T.LineSegments(new T.WireframeGeometry(g), lines);
    wire.scale.setScalar(1.002);
    shell.add(wire);
  }

  return shell;
};
