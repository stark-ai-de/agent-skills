import * as T from "three";
import { printStage } from "./film";
import type { HelmetFrame, HelmetOptions } from "./motion";
import { createResolution } from "./resolution";
import { createStudio } from "./scene";
import type { Spectrum } from "./spectrum";

export interface Stage {
  compile: () => Promise<void>;
  draw: (frame: HelmetFrame, delta: number) => void;
  resize: (width: number) => void;
  dispose: () => void;
}

const createRenderer = (canvas: HTMLCanvasElement) => {
  const context = canvas.getContext("webgl2", {
    alpha: true,
    powerPreference: "high-performance",
  });

  if (!context) {
    throw new Error("WebGL 2 unavailable");
  }

  const renderer = new T.WebGLRenderer({ canvas, context, alpha: true });
  renderer.setClearColor(0x00_00_00, 0);
  renderer.debug.onShaderError = (gl, program) => {
    throw new Error(gl.getProgramInfoLog(program) ?? "Shader link failed");
  };

  return renderer;
};

const mount = (host: HTMLElement, canvas: HTMLCanvasElement, backend: string) => {
  if (canvas.parentElement !== host) {
    host.replaceChildren(canvas);
    host.dataset.renderer = backend;
  }
};

const unmount = (
  host: HTMLElement,
  source: HTMLCanvasElement,
  outputCanvas?: HTMLCanvasElement,
) => {
  if (host.firstChild === source || host.firstChild === outputCanvas) {
    host.replaceChildren();
    delete host.dataset.renderer;
  }
};

// WebGL is immediately usable; only switch outputs after a successful WebGPU frame.
const output = (source: HTMLCanvasElement, host: HTMLElement, invalidate: () => void) => {
  let gpu: Spectrum | undefined;
  let closed = false;
  let first = true;

  const fallback = () => {
    const previous = gpu;
    gpu = undefined;
    previous?.dispose();

    if (!closed) {
      invalidate();
    }
  };

  const upgrade = async () => {
    const { spectrum } = await import("./spectrum");

    if (closed) {
      return;
    }

    const pass = await spectrum(source, fallback);

    if (closed) {
      pass.dispose();
    } else {
      gpu = pass;
      invalidate();
    }
  };

  return {
    get backend() {
      return gpu ? ("webgpu" as const) : ("webgl2" as const);
    },
    show(frame: HelmetFrame) {
      try {
        gpu?.run(frame.effects);
      } catch {
        fallback();

        return;
      }

      mount(host, gpu?.canvas ?? source, this.backend);

      if (first && navigator.gpu !== undefined) {
        void upgrade().catch(fallback);
      }

      first = false;
    },
    dispose() {
      closed = true;

      unmount(host, source, gpu?.canvas);

      fallback();
    },
  };
};

// Use the very same shader and clock for the changing paper, with no second WebGL context.
// Copy just the empty exposure before rendering the transparent foreground at catalog size.
const pageField = (renderer: T.WebGLRenderer, film: ReturnType<typeof printStage>) => {
  const canvas = document.createElement("canvas");
  canvas.dataset.helmetBackdrop = "";
  canvas.setAttribute("aria-hidden", "true");
  canvas.width = 384;
  canvas.height = 384;
  const ctx = canvas.getContext("2d", { alpha: false });

  return {
    draw() {
      if (!ctx) {
        return;
      }

      film.field(true);
      renderer.render(film.screen, film.camera);
      film.field(false);
      ctx.drawImage(renderer.domElement, 0, 0, canvas.width, canvas.height);

      if (!canvas.isConnected) {
        document.body.prepend(canvas);
      }
    },
    dispose() {
      canvas.remove();
    },
  };
};

const buildStage = (
  renderer: T.WebGLRenderer,
  host: HTMLElement,
  invalidate: () => void,
  background: HelmetOptions["background"],
): Stage => {
  const studio = createStudio(renderer);
  const target = new T.WebGLRenderTarget(1, 1, { samples: 4, colorSpace: T.SRGBColorSpace });
  const print = printStage(target.texture, studio.head, studio.camera, background === "boxed");
  const field = background === "full-page" ? pageField(renderer, print) : undefined;
  const display = output(renderer.domElement, host, invalidate);
  const resolution = createResolution();
  let width = host.clientWidth;

  return {
    async compile() {
      // Three selects different color-space programs for the target and the canvas.
      renderer.setRenderTarget(target);
      const scene = studio.compile();
      renderer.setRenderTarget(null);
      await Promise.all([scene, renderer.compileAsync(print.screen, print.camera)]);
    },
    resize(nextWidth) {
      width = nextWidth;
    },
    draw(frame, delta) {
      const side = resolution(width, devicePixelRatio, delta);

      if (side !== target.width) {
        renderer.setSize(side, side, false);
        target.setSize(side, side);
      }

      renderer.setRenderTarget(target);
      studio.draw(frame, target.width);
      print.update(frame.effects, display.backend);
      renderer.setRenderTarget(null);
      field?.draw();
      renderer.render(print.screen, print.camera);
      display.show(frame);
    },
    dispose() {
      field?.dispose();
      display.dispose();
      print.dispose();
      target.dispose();
      studio.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
};

export const createStage = async (
  host: HTMLElement,
  invalidate: () => void,
  controller: AbortController,
  background: HelmetOptions["background"] = "boxed",
): Promise<Stage> => {
  const { signal } = controller;
  const canvas = document.createElement("canvas");
  const renderer = createRenderer(canvas);

  let stage: Stage | undefined;

  try {
    stage = buildStage(renderer, host, invalidate, background);
    canvas.addEventListener(
      "webglcontextlost",
      () => {
        controller.abort();
      },
      { signal },
    );
    // compileAsync polls renderer state. Never dispose it under a pending compiler.
    await stage.compile();
    signal.throwIfAborted();
    signal.addEventListener("abort", stage.dispose, { once: true });

    return stage;
  } catch (error) {
    if (stage) {
      stage.dispose();
    } else {
      renderer.dispose();
      renderer.forceContextLoss();
    }

    throw error;
  }
};
