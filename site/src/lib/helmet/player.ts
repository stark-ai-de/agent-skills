import { HelmetAudio } from "./audio";
import { bindControls, resetControls, resolveControls } from "./controls";
import { createMotion } from "./motion";
import type { HelmetOptions } from "./motion";
import type { Stage } from "./stage";

// A grab is local to the pose. Only playback and page visibility gate the clock.
export class HelmetPlayer {
  private readonly controller = new AbortController();
  private readonly preference = matchMedia("(prefers-reduced-motion: reduce)");
  private readonly motion;
  private readonly background;
  private readonly area;
  private readonly toggle;
  private readonly release;
  private readonly audio;
  private stage?: Stage;
  private surface?: AbortController;
  private recovering = false;
  private interacted = false;
  private visible = false;
  private playing;
  private last?: number;
  private pending?: number;

  constructor(root: HTMLElement, options: HelmetOptions) {
    const area = root.querySelector<HTMLElement>("[data-orbit]");

    if (!area) {
      throw new Error("Missing helmet surface");
    }

    this.motion = createMotion(options);
    this.background = options.background ?? "boxed";
    root.dataset.background = this.background;
    this.area = area;
    this.playing = (options.autoplay ?? true) && !this.preference.matches;
    const controls = resolveControls(options);
    this.audio = controls.sound ? this.enableAudio(root) : undefined;
    this.toggle = controls.playback
      ? root.querySelector<HTMLButtonElement>("[data-playback]")
      : null;

    if (controls.drag) {
      this.release = this.enableDrag(root, controls.dragHint);
    }

    this.watch();
    this.setPlaying(this.playing);
  }

  private enableAudio(root: HTMLElement) {
    const sound = root.querySelector<HTMLButtonElement>("[data-sound]");

    return sound && window.AudioContext !== undefined
      ? new HelmetAudio(sound, this.controller.signal)
      : null;
  }

  private enableDrag(root: HTMLElement, showHint: boolean) {
    const { signal } = this.controller;
    const { area } = this;
    const hint = root.querySelector<HTMLElement>("[data-hint]");
    area.tabIndex = 0;
    area.setAttribute("role", "group");
    area.setAttribute("aria-label", "3D helmet. Drag or use the arrow keys to rotate.");
    area.setAttribute("aria-keyshortcuts", "ArrowLeft ArrowRight ArrowUp ArrowDown");

    const release = bindControls(
      area,
      this.motion,
      () => {
        // A key press can precede the first intersection notification.
        this.interacted = true;
        this.invalidate();
      },
      signal,
    );

    window.addEventListener("blur", release, { signal });

    if (hint && showHint) {
      hint.hidden = false;
      signal.addEventListener(
        "abort",
        () => {
          hint.hidden = true;
        },
        { once: true },
      );
    }

    return release;
  }

  private watch() {
    const { signal } = this.controller;

    const viewport = new IntersectionObserver((entries) => {
      // A single delivery can contain both an entrance and an exit for this area.
      this.visible = entries.at(-1)?.isIntersecting ?? false;
      this.sync();
    });

    const resize = () => {
      if (this.stage) {
        this.stage.resize(this.area.clientWidth);
        this.invalidate();
      }
    };

    const size = new ResizeObserver(resize);
    viewport.observe(this.area);
    size.observe(this.area);

    if (this.background === "full-page") {
      window.addEventListener("resize", resize, { signal });
      window.addEventListener("scroll", resize, { signal, passive: true });
    }

    this.watchPlayback(signal);
    signal.addEventListener(
      "abort",
      () => {
        viewport.disconnect();
        size.disconnect();
        this.stop();

        if (this.toggle) {
          this.toggle.hidden = true;
        }

        resetControls(this.area);
      },
      { once: true },
    );
  }

  private watchPlayback(signal: AbortSignal) {
    this.toggle?.addEventListener(
      "click",
      () => {
        this.setPlaying(!this.playing);
      },
      { signal },
    );
    this.preference.addEventListener(
      "change",
      () => {
        if (this.preference.matches) {
          this.setPlaying(false);
        }
      },
      { signal },
    );
    document.addEventListener("visibilitychange", this.sync, { signal });
  }

  private setPlaying(playing: boolean) {
    this.playing = playing;
    this.area.toggleAttribute("data-playing", playing);

    if (this.toggle) {
      this.toggle.hidden = false;
      this.toggle.setAttribute("aria-label", playing ? "Pause animation" : "Play animation");
      this.toggle.toggleAttribute("data-playing", playing);
    } else if (!playing) {
      // There is no way to restart playback after reduced motion stops autoplay.
      this.audio?.close();
    }

    this.sync();
  }

  private get onScreen() {
    return this.visible && !document.hidden;
  }

  private readonly sync = () => {
    this.stop();

    const active = this.onScreen;
    this.audio?.sync(this.playing && active);

    if (!active) {
      this.release?.();

      return;
    }

    if (this.playing || this.interacted || this.surface) {
      this.invalidate();
    }
  };

  private stop() {
    if (this.pending !== undefined) {
      cancelAnimationFrame(this.pending);
    }

    this.pending = undefined;
    this.last = undefined;
  }

  // A lost surface owns only its GPU resources. Keep input, clocks and visibility alive.
  private readonly recover = () => {
    if (this.controller.signal.aborted) {
      return;
    }

    if (this.recovering) {
      this.dispose();

      return;
    }

    this.stop();
    this.recovering = true;
    this.interacted = true;
    this.stage = undefined;
    this.surface = undefined;
    this.audio?.sync(false);
    this.invalidate();
  };

  private async load() {
    const surface = new AbortController();
    this.surface = surface;
    const { createStage } = await import("./stage");

    if (surface.signal.aborted) {
      return;
    }

    surface.signal.addEventListener("abort", this.recover, { once: true });

    try {
      const stage = await createStage(this.area, this.invalidate, surface, this.background);

      if (!surface.signal.aborted) {
        this.stage = stage;
        stage.resize(this.area.clientWidth);
        this.sync();
      }
    } catch (error) {
      // A replacement may already be compiling when the old compile promise settles.
      if (!surface.signal.aborted) {
        throw error;
      }
    }
  }

  private readonly invalidate = () => {
    if (this.controller.signal.aborted || !this.onScreen) {
      return;
    }

    if (!this.stage) {
      if (!this.surface) {
        void this.load().catch(this.dispose);
      }

      return;
    }

    this.pending ??= requestAnimationFrame(this.paint);
  };

  private readonly paint = (now: number) => {
    this.pending = undefined;
    // The wake and resolution samplers bound their own steps. Keep the score on wall time.
    const delta = this.last === undefined ? 0 : Math.max(0, now - this.last) / 1000;

    try {
      const frame = this.motion.advance(delta, this.playing);
      this.stage?.draw(frame, delta);
      this.recovering = false;
      this.audio?.update(frame.effects, this.area.dataset.dragging !== undefined);
    } catch {
      this.dispose();

      return;
    }

    if (this.playing) {
      this.last = now;
      this.invalidate();
    }
  };

  readonly dispose = () => {
    this.controller.abort();
    this.surface?.abort();
  };
}
