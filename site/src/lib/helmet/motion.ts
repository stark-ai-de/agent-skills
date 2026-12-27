import type { Pose, RotationOptions } from "./rotation";
import type { Effects } from "./score";
import { createRotation } from "./rotation";
import { createScore } from "./score";

interface HelmetControls {
  /** Pointer, touch and arrow key rotation. */
  drag?: boolean;
  dragHint?: boolean;
  playback?: boolean;
  sound?: boolean;
}

export interface HelmetOptions extends RotationOptions {
  /** false disables all controls, or set each independently. */
  controls?: boolean | HelmetControls;
  background?: "boxed" | "full-page" | "none";
  /** Offer opt-in sound effects. Playback always starts muted. */
  sound?: boolean;
  /** Start all animation automatically unless reduced motion is requested. */
  autoplay?: boolean;
  /** Optional fixed seed for reproducible effects. */
  seed?: number;
  /** Independent multiplier for materials, lights, zoom and postprocessing. */
  effectSpeed?: number;
}

export interface HelmetFrame {
  pose: Pose;
  effects: Effects;
}

export interface Motion {
  grab: () => void;
  drag: (dx: number, dy: number) => void;
  release: () => void;
  advance: (delta: number) => HelmetFrame;
}

const validateFlag = (key: string, value: boolean | undefined) => {
  if (value !== undefined && ![true, false].includes(value)) {
    throw new TypeError(`${key} must be a boolean`);
  }
};

const validatePlayback = ({
  controls,
  background = "boxed",
  autoplay,
  autoRotate,
  sound,
}: HelmetOptions) => {
  if (!["boxed", "full-page", "none"].includes(background)) {
    throw new TypeError("Unknown helmet background");
  }

  validateFlag("autoplay", autoplay);
  validateFlag("autoRotate", autoRotate);
  validateFlag("sound", sound);

  if (Array.isArray(controls)) {
    throw new TypeError("Expected a boolean or individual helmet controls");
  }

  if (!(controls instanceof Object)) {
    validateFlag("controls", controls);

    return;
  }

  for (const key of ["drag", "dragHint", "playback", "sound"] as const) {
    validateFlag(`controls.${key}`, controls[key]);
  }
};

const validate = (options: HelmetOptions) => {
  validatePlayback(options);

  for (const key of ["rotationPeriod", "effectSpeed", "dragSensitivity", "maxTilt"] as const) {
    const value = options[key];

    if (value !== undefined && (!Number.isFinite(value) || value <= 0)) {
      throw new RangeError(`${key} must be a positive finite number`);
    }
  }

  if (options.seed !== undefined && !Number.isSafeInteger(options.seed)) {
    throw new RangeError("seed must be a safe integer");
  }
};

export const createMotion = (options: HelmetOptions = {}): Motion => {
  validate(options);

  const rotation = createRotation(options);
  const score = createScore(options.seed ?? Math.floor(Math.random() * 2 ** 32));
  const { effectSpeed = 1 } = options;

  return {
    grab: rotation.grab,
    drag: rotation.drag,
    release: rotation.release,
    advance(delta: number) {
      return { pose: rotation.advance(delta), effects: score(delta * effectSpeed) };
    },
  };
};
