import type { HelmetFrame } from "./motion";
import type { Spectrum, spectrum } from "./spectrum";

type LoadSpectrum = () => Promise<{ spectrum: typeof spectrum }>;

// WebGL is immediately usable. Switch outputs only after a successful WebGPU frame.
export class HelmetOutput {
  private readonly source;
  private readonly host;
  private readonly invalidate;
  private load?: LoadSpectrum;
  private gpu?: Spectrum;
  private closed = false;
  private lost = false;

  constructor(
    source: HTMLCanvasElement,
    host: HTMLElement,
    invalidate: () => void,
    load: LoadSpectrum | undefined = navigator.gpu === undefined
      ? undefined
      : async () => await import("./spectrum"),
  ) {
    this.source = source;
    this.host = host;
    this.invalidate = invalidate;
    this.load = load;
  }

  private unmount(canvas: HTMLCanvasElement) {
    if (this.host.firstChild === canvas) {
      this.host.replaceChildren();
      delete this.host.dataset.renderer;
    }
  }

  private readonly fallback = () => {
    const previous = this.gpu;
    this.gpu = undefined;
    this.lost = true;

    if (previous) {
      // The next redraw may be deferred indefinitely while the host is offscreen.
      this.unmount(previous.canvas);
      previous.dispose();
    }

    if (!this.closed) {
      this.invalidate();
    }
  };

  private async upgrade(loader: LoadSpectrum) {
    const { spectrum } = await loader();

    if (this.closed) {
      return;
    }

    const pass = await spectrum(this.source, this.fallback);

    if (this.closed || this.lost) {
      pass.dispose();
    } else {
      this.gpu = pass;
      this.invalidate();
    }
  }

  get backend() {
    return this.gpu ? ("webgpu" as const) : ("webgl2" as const);
  }

  show(frame: HelmetFrame) {
    if (this.closed) {
      return;
    }

    try {
      this.gpu?.run(frame.effects);
    } catch {
      this.fallback();

      return;
    }

    const canvas = this.gpu?.canvas ?? this.source;

    if (canvas.parentElement !== this.host) {
      this.host.replaceChildren(canvas);
      this.host.dataset.renderer = this.backend;
    }

    if (this.load) {
      void this.upgrade(this.load).catch(this.fallback);
      this.load = undefined;
    }
  }

  dispose() {
    this.closed = true;
    this.unmount(this.source);
    this.fallback();
  }
}
