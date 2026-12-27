import * as T from "three";
import type { Effects } from "./score";
import { drawTracers } from "./tracers";
import fragmentShader from "./print.glsl?raw";

const plate = (width: number, height: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  if (!ctx) {
    throw new Error("Missing 2D context");
  }

  const map = new T.CanvasTexture(canvas);
  map.minFilter = T.LinearFilter;
  map.generateMipmaps = false;

  return { ctx, map };
};

const typeSheet = () => {
  const { ctx, map } = plate(384, 32);
  ctx.font = "bold 27px monospace";
  ctx.fillStyle = "white";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const glyphs = " .:;=+^*/?#%ZX8@";

  for (let i = 0; i < glyphs.length; i += 1) {
    ctx.fillText(glyphs[i], i * 24 + 12, 16);
  }

  return map;
};

interface Film {
  screen: T.Mesh;
  camera: T.Camera;
  field: (active: boolean) => void;
  update: (effects: Effects, backend: "webgl2" | "webgpu") => void;
  dispose: () => void;
}

// A square view keeps the projection independent of the page and its pixel ratio.
export const printStage = (art: T.Texture, head: T.Group, view: T.Camera, boxed: boolean): Film => {
  const { ctx, map: notes } = plate(540, 540);
  ctx.scale(0.5, 0.5);

  const uniforms = {
    boxed: { value: boxed },
    fieldOnly: { value: false },
    art: { value: art },
    letters: { value: typeSheet() },
    notes: { value: notes },
    pulse: { value: new T.Vector4() },
    material: { value: new T.Vector4() },
    scope: { value: new T.Vector4() },
    scan: { value: new T.Vector4() },
  };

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
    field(active) {
      uniforms.fieldOnly.value = active;
    },
    update(s, backend) {
      drawTracers(ctx, head, view, s);
      notes.needsUpdate = true;
      uniforms.pulse.value.set(s.time, s.phase, s.error, s.jitter);
      uniforms.material.value.set(s.glass, s.negative, s.acid, s.heat * s.sweep);
      uniforms.scope.value.set(s.glyph, s.cell, s.poly, s.burn);
      uniforms.scan.value.set(s.scan, s.lensPhase, s.shift, backend === "webgpu" ? 0 : 1);
    },
    dispose() {
      notes.dispose();
      uniforms.letters.value.dispose();
      screen.geometry.dispose();
      paper.dispose();
    },
  };
};
