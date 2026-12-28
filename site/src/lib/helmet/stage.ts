import * as T from "three";
import { createWake } from "./wake";
import { printStage } from "./film";
import type { HelmetFrame, HelmetOptions } from "./motion";
import { createResolution } from "./resolution";
import { createStudio } from "./scene";
import { HelmetOutput } from "./output";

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
  renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
    throw new Error(
      [gl.getShaderInfoLog(vertex), gl.getShaderInfoLog(fragment), gl.getProgramInfoLog(program)]
        .filter(Boolean)
        .join(" "),
    );
  };

  return renderer;
};

// The page's only refracted print is acid ink. The lens itself lives on the foreground.
const fieldTick = (s: HelmetFrame["effects"]) =>
  s.error || s.acid || (s.negative > 0 && s.negative < 1) || (s.glass > 0 && s.glass < 1)
    ? Number.NaN
    : Math.floor(Math.fround(s.phase) * 72) + 72 * s.negative + 144 * s.glass;

const pageField = (
  renderer: T.WebGLRenderer,
  film: ReturnType<typeof printStage>,
  host: HTMLElement,
) => {
  const canvas = document.createElement("canvas");
  canvas.dataset.helmetBackdrop = "";
  canvas.setAttribute("aria-hidden", "true");
  const ctx = canvas.getContext("2d", { alpha: false });
  let previous = Number.NaN;
  let previousSide = 0;

  const drawTiles = (context: CanvasRenderingContext2D, side: number, w: number, h: number) => {
    for (let y = 0; y < h; y += side) {
      for (let x = 0; x < w; x += side) {
        // WebGL counts from the bottom while the destination counts from the top.
        film.field(x, h - y - side, w, h);
        renderer.render(film.screen, film.camera);
        context.drawImage(renderer.domElement, x, y);
      }
    }

    film.field();
  };

  return {
    draw(width: number, effects: HelmetFrame["effects"]) {
      if (!ctx || width <= 0) {
        return;
      }

      if (!canvas.isConnected) {
        document.body.prepend(canvas);
      }

      const side = renderer.domElement.width;
      const density = side / width;
      const w = Math.round(canvas.clientWidth * density);
      const h = Math.round(canvas.clientHeight * density);
      const tick = fieldTick(effects);

      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      } else if (tick === previous && side === previousSide) {
        return;
      }

      previous = tick;
      previousSide = side;

      film.align(effects, host, canvas);

      drawTiles(ctx, side, w, h);
    },
    dispose() {
      canvas.remove();
    },
  };
};

type Studio = ReturnType<typeof createStudio>;

const resizeTarget = (renderer: T.WebGLRenderer, target: T.WebGLRenderTarget, side: number) => {
  if (side !== target.width) {
    renderer.setSize(side, side, false);
    target.setSize(side, side);
  }
};

const compileScene = async (
  renderer: T.WebGLRenderer,
  target: T.WebGLRenderTarget,
  studio: Studio,
) => {
  // Three selects different color-space programs for the target and the canvas.
  renderer.setRenderTarget(target);
  const scene = studio.compile();
  renderer.setRenderTarget(null);
  await scene;
};

const effectsPass = (
  renderer: T.WebGLRenderer,
  studio: Studio,
  target: T.WebGLRenderTarget,
  boxed: boolean,
) => {
  const cutaway = new T.WebGLRenderTarget(1, 1, { depthBuffer: false, samples: 4 });
  const wake = createWake(renderer, target.texture);
  const print = printStage(target.texture, studio.head, studio.camera, boxed);

  return {
    print,
    async compile() {
      await Promise.all([
        compileScene(renderer, target, studio),
        wake.compile(),
        renderer.compileAsync(print.screen, print.camera),
      ]);
    },
    update(frame: HelmetFrame, delta: number) {
      const { scan } = frame.effects;

      if (scan > 0) {
        const side = Math.min(896, target.width);

        if (cutaway.width !== side) {
          cutaway.setSize(side, side);
        }

        renderer.setRenderTarget(cutaway);
        studio.inspect();
      }

      print.layers(scan > 0 ? cutaway.texture : null, wake.draw(frame, delta));
    },
    dispose() {
      print.dispose();
      cutaway.dispose();
      wake.dispose();
    },
  };
};

const buildStage = (
  renderer: T.WebGLRenderer,
  host: HTMLElement,
  invalidate: () => void,
  background: HelmetOptions["background"],
): Stage => {
  const boxed = background === "boxed";
  const studio = createStudio(renderer, boxed);
  const target = new T.WebGLRenderTarget(1, 1, { samples: 4, colorSpace: T.SRGBColorSpace });
  const passes = effectsPass(renderer, studio, target, boxed);
  const { print } = passes;
  const field = background === "full-page" ? pageField(renderer, print, host) : undefined;
  const display = new HelmetOutput(renderer.domElement, host, invalidate);
  const resolution = createResolution();
  let width = host.clientWidth;

  return {
    async compile() {
      await passes.compile();
    },
    resize(nextWidth) {
      width = nextWidth;
    },
    draw(frame, delta) {
      const side = resolution(width, devicePixelRatio, delta);

      resizeTarget(renderer, target, side);

      renderer.setRenderTarget(target);
      studio.draw(frame, side);
      passes.update(frame, delta);
      print.update(frame.effects, display.backend);
      renderer.setRenderTarget(null);
      field?.draw(width, frame.effects);
      renderer.render(print.screen, print.camera);
      display.show(frame);
    },
    dispose() {
      field?.dispose();
      display.dispose();
      passes.dispose();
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
