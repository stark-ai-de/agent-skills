import * as T from "three";
import { batchTrim } from "./batch";
import { coarse, emitter, fold, rail } from "./geometry";
import { fitOptics } from "./optics";
import type { Palette } from "./optics";
import { centerPlates } from "./plates";
import { sidePlates } from "./side-plates";
import type { Point, Plate } from "./plates";

export interface Helmet {
  head: T.Group;
  halo: T.Group;
  arcs: T.MeshBasicMaterial[];
  parts: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[];
  details: T.Group;
  low: T.Group;
}

const plating = (head: T.Group, colors: Palette) => {
  const finishes = new Map<T.Material, T.Material>();

  const add = (plate: Plate, side: number) => {
    const [finish] = plate;
    const nose = side > 0 ? colors.bright : colors.edge;
    const base = finish === "nose" ? nose : colors[finish];
    let material = finishes.get(base);

    if (!material) {
      material = base.clone();
      material.vertexColors = true;
      finishes.set(base, material);
    }

    head.add(new T.Mesh(fold(plate, side), material));
  };

  for (const plate of centerPlates) {
    add(plate, 1);
  }

  for (const side of [-1, 1]) {
    for (const plate of sidePlates) {
      add(plate, side);
    }
  }
};

const lining = (head: T.Group, details: T.Group, colors: Palette) => {
  const { ink, gun, cyan, satin } = colors;

  const ball = (p: Point, scale: Point, material: T.Material) => {
    const part = new T.Mesh(new T.SphereGeometry(1, 40, 28), material);
    part.position.set(...p);
    part.scale.set(...scale);
    head.add(part);
  };

  // A continuous dark inner liner is visible in the panel gaps.
  ball([0, 0.06, 0], [1.16, 1.36, 1.14], ink);
  ball([0, 0.23, -0.19], [1.105, 1.24, 1.055], gun);
  ball([0, -0.55, -0.1], [0.965, 0.88, 0.95], gun);
  ball([0, -0.3, 0.64], [0.83, 1.05, 0.6], ink);

  for (let i = 0; i < 6; i += 1) {
    const y = 0.32 - i * 0.15;
    const z = -1.38 + Math.abs(y) * 0.3;
    const width = 0.31 - Math.abs(y) * 0.14;

    for (const sign of [-1, 1]) {
      details.add(
        rail([0, y - 0.07, z], [width * sign, y, z + 0.125], 0.026, i === 1 ? cyan : satin),
      );
    }
  }
};

const trim = (details: T.Group, side: number, colors: Palette) => {
  const { cyan, bright, edge, satin, gun, steel } = colors;
  const point = ([x, y, z]: Point): Point => [x * side, y, z];

  const strip = (a: Point, b: Point, r: number, m: T.Material) =>
    details.add(rail(point(a), point(b), r, m));

  strip([0.48, 0.33, -1.2], [0.45, -0.38, -1.17], 0.016, cyan);
  strip([0.46, -0.43, -1.145], [0.41, -0.64, -1.04], 0.012, bright);
  strip([1.105, 0.86, -0.15], [1.25, 1.59, -0.613], 0.009, cyan);
  strip([0.985, -0.64, 0.18], [0.61, -1.19, 0.47], 0.021, cyan);
  strip([0.76, 0.46, 1.063], [0.43, 0.345, 1.27], 0.016, edge);
  strip([0.43, 0.345, 1.27], [0.18, 0.15, 1.407], 0.014, edge);
  strip([0.88, -0.29, 1.008], [0.525, -0.834, 1.055], 0.022, cyan);
  strip([0.96, -0.24, 0.793], [0.665, -0.847, 0.911], 0.018, satin);
  strip([0.575, -0.6, 1.128], [0.328, -0.959, 1.232], 0.013, steel);

  for (let k = 0; k < 3; k += 1) {
    strip(
      [1.057 - 0.058 * k, -0.37 - 0.14 * k, 0.23],
      [1.04 - 0.044 * k, -0.3 - 0.14 * k, -0.36],
      0.032,
      k === 0 ? bright : steel,
    );
    strip(
      [0.316 + k * 0.067, -0.55 + k * 0.079, 1.357 - k * 0.044],
      [0.258 + k * 0.068, -0.692 + k * 0.08, 1.334 - k * 0.037],
      0.018,
      gun,
    );
  }
};

const hubs = (head: T.Group, side: number, colors: Palette) => {
  const { ink, satin, gun, steel, blue, cyan, white, bright } = colors;

  const rings: [number, number, number, T.Material, number?][] = [
    [1.11, 0.414, 0.26, ink, 8],
    [1.215, 0.36, 0.13, satin, 8],
    [1.284, 0.304, 0.075, gun, 8],
    [1.318, 0.239, 0.045, steel],
    [1.34, 0.192, 0.035, ink],
    [1.361, 0.137, 0.025, blue],
    [1.378, 0.112, 0.016, cyan],
    [1.39, 0.071, 0.016, white],
  ];

  const ring = (xyz: Point, radius: number, size: [number, number], material: T.Material) => {
    const part = new T.Mesh(new T.CylinderGeometry(radius, radius, ...size), material);
    part.position.set(...xyz);
    part.rotation.z = Math.PI / 2;
    head.add(part);
  };

  for (const [x, r, d, m, n = 32] of rings) {
    ring([side * x, 0.105, -0.07], r, [d, n], m);
  }

  for (let i = 0; i < 6; i += 1) {
    const a = (i * Math.PI) / 3;
    ring(
      [side * 1.34, 0.105 + Math.cos(a) * 0.265, -0.07 + Math.sin(a) * 0.265],
      0.019,
      [0.027, 6],
      bright,
    );
  }
};

const lights = (head: T.Group, colors: Palette) => {
  const { steel, ink, cyan, white } = colors;
  const material = emitter();

  const glow = (xyz: Point, width: number, height = width) => {
    const sprite = new T.Sprite(material);
    sprite.position.set(...xyz);
    sprite.scale.set(width, height, 1);
    head.add(sprite);
  };

  for (const [r, z, m] of [
    [0.171, 1.45, steel],
    [0.139, 1.475, ink],
    [0.101, 1.494, cyan],
    [0.061, 1.514, white],
  ] as const) {
    const part = new T.Mesh(new T.CylinderGeometry(r, r, 0.038, 32), m);
    part.position.set(0, -1.018, z);
    part.rotation.x = Math.PI / 2;
    head.add(part);
  }

  glow([0, -1.018, 1.55], 0.47);
  glow([0, 0.775, 1.498], 0.77);

  for (const side of [-1, 1]) {
    glow([side * 1.41, 0.105, -0.07], 0.57);
    glow([side * 0.465, 0.2, 1.325], 0.91, 0.49);
  }
};

export const buildHelmet = (): Helmet => {
  const head = new T.Group();
  const details = new T.Group();
  const low = new T.Group();
  const { colors, halo, arcs } = fitOptics(head);
  batchTrim(head);
  lining(head, details, colors);
  plating(head, colors);

  for (const side of [-1, 1]) {
    trim(details, side, colors);
    hubs(head, side, colors);
  }

  batchTrim(details);
  lights(head, colors);

  const parts = head.children.filter(
    (part): part is T.Mesh<T.BufferGeometry, T.MeshStandardMaterial> =>
      part instanceof T.Mesh && part.material instanceof T.MeshStandardMaterial,
  );

  const lines = new T.LineBasicMaterial({
    color: 0x51_e9_fa,
    transparent: true,
    opacity: 0.54,
    depthWrite: false,
  });

  for (const part of parts) {
    low.add(coarse(part, lines));
  }

  head.add(details, low);

  return { head, halo, arcs, parts, details, low };
};
