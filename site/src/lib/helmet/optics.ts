import * as T from "three";
import optics from "virtual:helmet-optics";

const metal = (color: number, metalness = 0.66, roughness = 0.31) =>
  new T.MeshPhysicalMaterial({
    color,
    metalness,
    roughness,
    side: T.DoubleSide,
    iridescence: metalness * 0.52,
    iridescenceIOR: 1.42,
    iridescenceThicknessRange: [130, 365],
  });

const lit = (color: number) => new T.MeshBasicMaterial({ color, side: T.DoubleSide });

const palette = () => {
  const { colors } = optics;

  return {
    ink: metal(colors.ink, 0.35, 0.46),
    gun: metal(colors.gun),
    steel: metal(colors.steel),
    satin: metal(colors.satin),
    bright: metal(colors.bright),
    edge: metal(colors.edge, 0.47, 0.23),
    cyan: lit(colors.cyan),
    blue: lit(colors.blue),
    white: lit(colors.white),
  };
};

const geometry = ({ vertices, indices }: { vertices: number[]; indices: number[] }) => {
  const surface = new T.BufferGeometry();
  surface.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      vertices.map((v) => v / 10_000),
      3,
    ),
  );
  surface.setIndex(indices);

  return surface;
};

export type Palette = ReturnType<typeof palette>;

interface Optics {
  colors: Palette;
  halo: T.Group;
  arcs: T.MeshBasicMaterial[];
}

export const fitOptics = (head: T.Group): Optics => {
  const colors = palette();
  const halo = new T.Group();

  for (const inlay of optics.inlays) {
    head.add(new T.Mesh(geometry(inlay), colors[inlay.finish]));
  }

  const arcs = optics.arcs.map((data) => {
    const material = new T.MeshBasicMaterial({
      color: data.color,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      forceSinglePass: true,
    });

    const arc = new T.Mesh(geometry(data), material);
    arc.position.z = data.z;
    halo.add(arc);

    return material;
  });

  return { colors, halo, arcs };
};
