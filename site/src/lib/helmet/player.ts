import { HelmetAudio } from "./audio";
import { bindControls, resolveControls } from "./controls";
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
  private loading = false;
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

    if (sound && window.AudioContext !== undefined) {
      return new HelmetAudio(sound, this.controller.signal);
    }

    return null;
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

    const viewport = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.sync();
    });

    const size = new ResizeObserver(() => {
      if (this.stage) {
        this.stage.resize(this.area.clientWidth);
        this.invalidate();
      }
    });

    viewport.observe(this.area);
    size.observe(this.area);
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

        for (const attr of [
          "tabindex",
          "role",
          "aria-label",
          "aria-keyshortcuts",
          "data-playing",
        ]) {
          this.area.removeAttribute(attr);
        }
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
    document.addEventListener(
      "visibilitychange",
      () => {
        this.sync();
      },
      { signal },
    );
  }

  private setPlaying(playing: boolean) {
    this.playing = playing;
    this.area.toggleAttribute("data-playing", playing);

    if (this.toggle) {
      this.toggle.hidden = false;
      this.toggle.setAttribute("aria-label", playing ? "Pause animation" : "Play animation");
      this.toggle.toggleAttribute("data-playing", playing);
    }

    this.sync();
  }

  private get onScreen() {
    return this.visible && !document.hidden;
  }

  private sync() {
    this.stop();

    const active = this.onScreen;
    this.audio?.sync(this.playing && active);

    if (!active) {
      this.release?.();

      return;
    }

    if (this.playing || this.interacted || this.stage) {
      this.invalidate();
    }
  }

  private stop() {
    if (this.pending !== undefined) {
      cancelAnimationFrame(this.pending);
    }

    this.pending = undefined;
    this.last = undefined;
  }

  private async load() {
    this.loading = true;
    const { signal } = this.controller;

    const { createStage } = await import("./stage");

    if (signal.aborted) {
      return;
    }

    this.stage = await createStage(this.area, this.invalidate, this.controller, this.background);
    this.stage.resize(this.area.clientWidth);
    this.invalidate();
  }

  private readonly invalidate = () => {
    if (this.controller.signal.aborted || !this.onScreen) {
      return;
    }

    if (!this.stage) {
      if (!this.loading) {
        void this.load().catch(this.dispose);
      }

      return;
    }

    this.pending ??= requestAnimationFrame(this.paint);
  };

  private readonly paint = (now: number) => {
    this.pending = undefined;
    const delta = this.last === undefined ? 0 : Math.min(0.1, Math.max(0, now - this.last) / 1000);

    try {
      const frame = this.motion.advance(delta);
      this.stage?.draw(frame, delta);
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
  };
}
