import * as T from "three";
import type { Effects } from "./score";
import { drawTracers } from "./tracers";
import fragmentShader from "./print.glsl?raw";

import { plate } from "./plates-map";

const channels = (art: T.Texture, boxed: boolean, notes: T.Texture) => ({
  boxed: { value: boxed },
  fieldCenter: { value: new T.Vector2() },
  fieldTile: { value: new T.Vector4(0, 0, 0, 0) },
  art: { value: art },
  cutaway: new T.Uniform<T.Texture | null>(null),
  trail: new T.Uniform<T.Texture | null>(null),
  panels: { value: new T.Vector2() },
  act: { value: new T.Vector4() },

  notes: { value: notes },
  pulse: { value: new T.Vector4() },
  material: { value: new T.Vector4() },
  scope: { value: new T.Vector4() },
  scan: { value: new T.Vector4() },
});

const alignField = (center: T.Vector2, host: HTMLElement, canvas: HTMLCanvasElement) => {
  const area = host.getBoundingClientRect();
  const page = canvas.getBoundingClientRect();

  // The fixed page and the scrolling helmet use opposite vertical axes in GLSL.
  center.set(
    (area.left - page.left + (area.width - page.width) / 2) / area.width,
    (page.top - area.top + (page.height - area.height) / 2) / area.width,
  );
};

interface Film {
  screen: T.Mesh;
  camera: T.Camera;
  align: (s: Effects, host: HTMLElement, canvas: HTMLCanvasElement) => void;
  field: (...tile: [] | [number, number, number, number]) => void;
  layers: (cutaway: T.Texture | null, trail: T.Texture | null) => void;
  update: (effects: Effects, backend: "webgl2" | "webgpu") => void;
  dispose: () => void;
}

// A square view keeps the projection independent of the page and its pixel ratio.
export const printStage = (art: T.Texture, head: T.Group, view: T.Camera, boxed: boolean): Film => {
  const { ctx, map: notes } = plate(540, 540);
  ctx.scale(0.5, 0.5);

  const uniforms = channels(art, boxed, notes);

  const paper = new T.ShaderMaterial({
    uniforms,
    depthWrite: false,
    depthTest: false,
    vertexShader: `varying vec2 tex;void main(){tex=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader,
  });

  const screen = new T.Mesh(new T.PlaneGeometry(2, 2), paper);
  screen.frustumCulled = false;
  const camera = new T.Camera();

  return {
    screen,
    camera,
    align(s, host, canvas) {
      if (!s.scan || !s.acid) {
        return;
      }

      alignField(uniforms.fieldCenter.value, host, canvas);
    },
    field(x = 0, y = 0, width = 0, height = 0) {
      uniforms.fieldTile.value.set(x, y, width, height);
    },
    layers(cutaway, trail) {
      uniforms.cutaway.value = cutaway;
      uniforms.trail.value = trail;
    },
    update(s, backend) {
      uniforms.panels.value.set(s.panels, s.wipe);
      uniforms.act.value.set(s.awake, s.pulse, s.trail, s.scatter);
      drawTracers(ctx, head, view, s);
      notes.needsUpdate = true;
      uniforms.pulse.value.set(s.time, s.phase, s.error, s.jitter);
      uniforms.material.value.set(s.glass, s.negative, s.acid, s.heat * s.sweep);
      uniforms.scope.value.set(s.glyph, s.cell, s.poly, s.burn);
      uniforms.scan.value.set(s.scan, s.lensPhase, s.shift, backend === "webgpu" ? 0 : 1);
    },
    dispose() {
      notes.dispose();

      screen.geometry.dispose();
      paper.dispose();
    },
  };
};
