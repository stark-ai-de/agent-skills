import type { HelmetOptions, Motion } from "./motion";

export const resolveControls = ({ controls, sound }: HelmetOptions) => {
  const enabled = controls !== false;
  const flags = controls instanceof Object ? controls : {};
  const drag = enabled && flags.drag !== false;
  const audio = flags.sound ?? sound;

  return {
    drag,
    dragHint: drag && flags.dragHint !== false,
    playback: enabled && flags.playback !== false,
    sound: enabled && sound !== false && Boolean(audio),
  };
};

const steps = new Map<string, [number, number]>([
  ["ArrowLeft", [-1, 0]],
  ["ArrowRight", [1, 0]],
  ["ArrowUp", [0, -1]],
  ["ArrowDown", [0, 1]],
]);

// Capture on the stable wrapper, not on the replaceable WebGPU/WebGL canvas.
const bindPointer = (
  area: HTMLElement,
  motion: Motion,
  invalidate: () => void,
  signal: AbortSignal,
): (() => void) => {
  let active: PointerEvent | undefined;
  let width = 1;

  const end = (event?: PointerEvent) => {
    if (!active || (event && event.pointerId !== active.pointerId)) {
      return;
    }

    const { pointerId } = active;

    active = undefined;
    motion.release();
    delete area.dataset.dragging;

    if (area.hasPointerCapture(pointerId)) {
      area.releasePointerCapture(pointerId);
    }
  };

  const down = (event: PointerEvent) => {
    if (active || !event.isPrimary || event.button !== 0) {
      return;
    }

    area.setPointerCapture(event.pointerId);
    active = event;
    width = Math.max(1, area.clientWidth);
    area.dataset.dragging = "";
    motion.grab();
  };

  const move = (event: PointerEvent) => {
    if (active?.pointerId !== event.pointerId) {
      return;
    }

    if (event.buttons % 2 === 0) {
      end(event);

      return;
    }

    motion.drag((event.clientX - active.clientX) / width, (event.clientY - active.clientY) / width);
    active = event;
    invalidate();
  };

  area.addEventListener("pointerdown", down, { signal });
  area.addEventListener("pointermove", move, { signal });

  for (const kind of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
    area.addEventListener(kind, end, { signal });
  }

  return end;
};

export const bindControls = (
  area: HTMLElement,
  motion: Motion,
  invalidate: () => void,
  signal: AbortSignal,
): (() => void) => {
  area.addEventListener(
    "keydown",
    (event) => {
      const step = steps.get(event.key);

      if (
        !step ||
        area.dataset.dragging !== undefined ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      ) {
        return;
      }

      event.preventDefault();
      motion.drag(step[0] / 24, step[1] / 48);
      invalidate();
    },
    { signal },
  );

  const end = bindPointer(area, motion, invalidate, signal);

  const release = () => {
    end();
  };

  signal.addEventListener("abort", release, { once: true });

  return release;
};

export const resetControls = (area: HTMLElement) => {
  for (const attr of ["tabindex", "role", "aria-label", "aria-keyshortcuts", "data-playing"]) {
    area.removeAttribute(attr);
  }
};
