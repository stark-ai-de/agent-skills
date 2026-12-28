import * as T from "three";
import type { HelmetFrame } from "./motion";
import fragmentShader from "./wake.glsl?raw";

const buffer = () => new T.WebGLRenderTarget(320, 320, { depthBuffer: false });

// Keep feedback off the CPU and independent of the multisampled scene target.
export const createWake = (renderer: T.WebGLRenderer, artwork: T.Texture) => {
  let read = buffer();
  let write = buffer();
  let active = false;
  const camera = new T.Camera();

  const uniforms = {
    artwork: { value: artwork },
    history: { value: read.texture },
    flow: { value: new T.Vector4() },
    resetWake: { value: 1 },
  };

  const shader = new T.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: "varying vec2 tex;void main(){tex=uv;gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader,
  });

  const screen = new T.Mesh(new T.PlaneGeometry(2, 2), shader);
  screen.frustumCulled = false;

  return {
    async compile() {
      await renderer.compileAsync(screen, camera);
    },
    draw({ effects: s, impulse }: HelmetFrame, delta: number) {
      if (s.trail === 0) {
        active = false;

        return null;
      }

      if (!active || delta > 0) {
        uniforms.history.value = read.texture;
        uniforms.resetWake.value = active ? 0 : 1;
        uniforms.flow.value.set(s.time, Math.min(delta, 0.1), impulse, s.trail);
        renderer.setRenderTarget(write);
        renderer.render(screen, camera);
        [read, write] = [write, read];
        active = true;
      }

      return read.texture;
    },
    dispose() {
      read.dispose();
      write.dispose();
      shader.dispose();
      screen.geometry.dispose();
    },
  };
};
