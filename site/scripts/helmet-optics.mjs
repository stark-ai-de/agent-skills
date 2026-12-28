import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { DOMParser } from "@xmldom/xmldom";
import * as T from "three";
import { SVGLoader } from "three/addons/loaders/SVGLoader.js";

// Three's loader expects the browser DOM. Only install it for this synchronous build step.
const contours = (svg) => {
  const previous = globalThis.DOMParser;
  globalThis.DOMParser ??= DOMParser;

  try {
    const { paths } = new SVGLoader().parse(svg);

    if (paths.length !== 378) {
      throw new Error("Unexpected icon contours");
    }

    return paths;
  } finally {
    if (previous === undefined) {
      delete globalThis.DOMParser;
    }
  }
};

// Basic materials need positions only. Weld repeated extrusion vertices at subpixel precision.
const pack = (geometry, transform) => {
  const position = geometry.getAttribute("position");
  const vertices = [];
  const indices = [];
  const cache = new Map();
  const count = geometry.index?.count ?? position.count;

  for (let i = 0; i < count; i += 1) {
    const k = geometry.index?.getX(i) ?? i;
    const xyz = transform(position.getX(k), position.getY(k), position.getZ(k));
    const point = xyz.map((v) => Math.round(v * 10_000));
    const key = point.join(",");

    if (!cache.has(key)) {
      cache.set(key, vertices.length / 3);
      vertices.push(...point);
    }

    indices.push(cache.get(key));
  }

  return { vertices, indices };
};

const inlay = (path, finish, project) => {
  const outline = path.subPaths[0].getPoints(6).map((p) => new T.Vector2(p.x, -p.y));
  const extruded = new T.ExtrudeGeometry(new T.Shape(outline), { depth: 1, bevelEnabled: false });

  return { finish, ...pack(extruded, (x, y, z) => project(x, -y, z)) };
};

// Undo the foreshortening of the original three-quarter view before fitting the lenses.
const visor = (paths, side) => {
  const left = side < 0;

  const eye = (id, scale, dz, finish) =>
    inlay(paths[id], finish, (x, y, z) => {
      const u = left ? (399 - x) / 64 : (x - 457) / 44;
      const v = left ? (368 - y) / 47 : (363 - y) / 38;
      const r = 0.46 + (u - 0.5) * scale * 0.566;

      return [side * r, 0.184 + (v - 0.5) * scale * 0.325, 1.519 - r * 0.557 + dz + 0.018 * z];
    });

  return [
    eye(left ? 261 : 369, 1.16, -0.021, "blue"),
    eye(left ? 261 : 369, 1, 0.005, "cyan"),
    eye(left ? 358 : 375, 1, 0.034, "white"),
  ];
};

const orbit = (paths) => {
  const indices = [
    4, 5, 6, 7, 9, 10, 11, 12, 13, 15, 16, 17, 18, 19, 20, 22, 26, 47, 204, 205, 206, 207, 212, 213,
    220, 224, 243, 268, 270,
  ];

  const foreground = new Set([26, 47, 204, 205, 213, 220, 243, 268, 270]);

  return indices.map((i) => {
    const arc = new T.ShapeGeometry(SVGLoader.createShapes(paths[i]), 6);

    return {
      color: paths[i].color.getHex(),
      z: foreground.has(i) ? 1.8 : -1.84,
      ...pack(arc, (x, y) => [(x - 315) * 0.008, (347 - y) * 0.008, 0]),
    };
  });
};

export const compileOptics = (svg) => {
  const paths = contours(svg);

  const palette = {
    ink: 0,
    gun: 35,
    steel: 27,
    satin: 154,
    bright: 155,
    edge: 157,
    cyan: 261,
    blue: 39,
    white: 358,
  };

  const colors = Object.fromEntries(
    Object.entries(palette).map(([name, id]) => [name, paths[id].color.getHex()]),
  );

  const beacon = (id, dz, finish) =>
    inlay(paths[id], finish, (x, y, z) => [
      (x - 427) * 0.009,
      0.906 - (y - 243) * 0.00742,
      1.37 + (y - 243) * 0.00235 + dz + z * 0.014,
    ]);

  const inlays = [
    ...visor(paths, -1),
    ...visor(paths, 1),
    beacon(302, 0.015, "cyan"),
    beacon(365, 0.047, "white"),
  ];

  return { colors, inlays, arcs: orbit(paths) };
};

const moduleId = "virtual:helmet-optics";
const icon = fileURLToPath(new URL("../public/icon.svg", import.meta.url));

export const helmetOptics = {
  name: "helmet-optics",
  resolveId(id) {
    return id === moduleId ? `\0${moduleId}` : null;
  },
  async load(id) {
    if (id !== `\0${moduleId}`) {
      return null;
    }

    this.addWatchFile(icon);
    const data = compileOptics(await readFile(icon, "utf-8"));

    return `export default ${JSON.stringify(data)};`;
  },
};
