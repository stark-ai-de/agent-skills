import type { Effects } from "./score";
import type { createSound } from "./sound";

// A gesture owns audio permission. Loading or suspending sound never gates the renderer.
export class HelmetAudio {
  private context?: AudioContext;
  private graph?: ReturnType<typeof createSound>;
  private enabled = false;
  private running = false;
  private readonly button;

  constructor(button: HTMLButtonElement, signal: AbortSignal) {
    this.button = button;
    this.show();
    button.hidden = false;
    button.addEventListener(
      "click",
      () => {
        void this.toggle().catch(this.close);
      },
      { signal },
    );
    signal.addEventListener("abort", this.close, { once: true });
  }

  private show() {
    this.button.setAttribute("aria-pressed", String(this.enabled));
    this.button.title = this.enabled ? "Mute helmet" : "Enable hard techno and helmet effects";
  }

  private async toggle() {
    this.enabled = !this.enabled;
    this.show();

    if (this.context) {
      this.sync(this.running);

      return;
    }

    const context = new AudioContext();
    this.context = context;
    this.sync(this.running);
    const { createSound } = await import("./sound");

    if (this.context === context) {
      this.graph = createSound(context);
    }
  }

  sync(playing: boolean): void {
    this.running = playing;

    if (this.context) {
      const active = this.enabled && playing;
      const transition = active ? this.context.resume() : this.context.suspend();
      void transition.catch(this.close);
    }
  }

  update(fx: Effects, dragging: boolean): void {
    if (this.enabled && this.running && this.graph) {
      try {
        this.graph.update(fx, dragging);
      } catch {
        this.close();
      }
    }
  }

  private readonly close = () => {
    const { context } = this;

    if (!context) {
      this.button.hidden = true;

      return;
    }

    this.context = undefined;
    this.enabled = false;
    this.show();
    this.button.hidden = true;
    this.graph?.dispose();
    this.graph = undefined;

    if (context.state !== "closed") {
      void context.close().catch(() => {
        // A browser may have already closed the device during teardown.
      });
    }
  };
}
