import { effect, frame, init, sampler, surface, texture } from "vgpu";
import type { Gpu, Texture } from "vgpu";
import type { Effects } from "./score";
import shader from "./refraction.wgsl";

export interface Spectrum {
  canvas: HTMLCanvasElement;
  run: (s: Effects) => void;
  dispose: () => void;
}

const upload = (gpu: Gpu, source: HTMLCanvasElement, input: Texture) => {
  gpu.gpu.queue.copyExternalImageToTexture(
    { source },
    { texture: input.gpu, premultipliedAlpha: true },
    input.size,
  );
};

const createPass = async (gpu: Gpu, source: HTMLCanvasElement) => {
  const canvas = document.createElement("canvas");

  const target = surface(gpu, canvas, {
    size: [1, 1],
    autoResize: false,
    dpr: 1,
    alphaMode: "premultiplied",
  });

  const linearTap = sampler(gpu, { minFilter: "linear", magFilter: "linear" });
  const fx = effect(gpu, shader, { label: "Spectral molt", set: { linearTap } });

  await fx.compile(target);

  let input: Texture | undefined;

  const resize = (width: number) => {
    const size: [number, number] = [width, width];
    target.resize(size);

    const next = texture(gpu, {
      size,
      kind: "2d",
      format: "rgba8unorm",
      usage: ["copy_dst", "render_attachment", "texture_binding"],
    });

    fx.set({ artwork: next });
    input?.destroy();

    return next;
  };

  return {
    canvas,
    run(s: Effects) {
      if (!input || input.size[0] !== source.width) {
        input = resize(source.width);
      }

      upload(gpu, source, input);
      fx.set({
        clock: [s.time, s.phase, s.error, s.jitter],
        plate: [s.scan, s.negative, s.acid, s.lensPhase],
        scale: [1, 1, 1 / source.width, 0],
        glow: [s.glass, s.cell, s.burn, s.glyph],
      });
      frame(gpu, (pass) => {
        pass.pass(target, fx);
      });
    },
    dispose() {
      gpu.dispose();
    },
  };
};

// vgpu owns the surface, pass and textures. A device failure leaves Three.js usable.
export const spectrum = async (
  source: HTMLCanvasElement,
  fallback: () => void,
): Promise<Spectrum> => {
  const gpu = await init({ powerPreference: "high-performance" });

  try {
    const pass = await createPass(gpu, source);

    const onLoss = () => {
      if (!gpu.disposed) {
        fallback();
      }
    };

    gpu.onError(onLoss);
    void gpu.lost.then(onLoss);

    return pass;
  } catch (error) {
    gpu.dispose();
    throw error;
  }
};
