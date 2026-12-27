declare module "virtual:helmet-optics" {
  // Only packed mesh data crosses the Vite boundary.
  interface Surface {
    vertices: number[];
    indices: number[];
  }

  type Light = "blue" | "cyan" | "white";

  type Finish = Light | "ink" | "gun" | "steel" | "satin" | "bright" | "edge";

  const optics: {
    colors: Record<Finish, number>;
    inlays: (Surface & { finish: Light })[];
    arcs: (Surface & { color: number; z: number })[];
  };

  export default optics;
}
