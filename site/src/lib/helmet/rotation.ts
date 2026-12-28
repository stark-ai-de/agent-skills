import { duration, phrase } from "./phrase";

export interface RotationOptions {
  autoRotate?: boolean;
  /** Seconds per turn, independent of the effect loop. */
  rotationPeriod?: number;
  /** Radians per full width of the interaction surface. */
  dragSensitivity?: number;
  /** Maximum manual pitch in radians. */
  maxTilt?: number;
}

export interface Pose {
  yaw: number;
  pitch: number;
  roll: number;
}

interface Rotation {
  advance: (secondsDelta: number) => Pose;
  grab: () => void;
  drag: (dx: number, dy: number) => void;
  release: () => void;
}

const poseAt = (cycles: number, yawOffset: number, pitchOffset: number): Pose => {
  const { q, split, scan, burn } = phrase(cycles % 1);

  return {
    yaw:
      cycles * Math.PI * 2 +
      0.53 -
      0.57 * (Math.sin(q + 0.28) - Math.sin(0.28)) -
      0.046 * Math.sin(3 * q) +
      0.32 * Math.sin(4 * q) * (1 - scan) +
      0.14 * Math.sin(7 * q) +
      yawOffset,
    pitch:
      0.106 +
      0.16 * Math.sin(q * 2) -
      0.08 * Math.sin(5 * q) +
      0.196 * Math.sin(q) * split -
      0.093 * burn +
      pitchOffset,
    roll: 0.145 * Math.sin(q * 3) + 0.21 * split - 0.165 * scan + 0.095 * burn,
  };
};

export const createRotation = (options: RotationOptions = {}): Rotation => {
  const {
    autoRotate = true,
    rotationPeriod = duration,
    dragSensitivity = Math.PI * 2,
    maxTilt = 0.6,
  } = options;

  let elapsed = 0;
  let yawOffset = 0;
  let pitchOffset = 0;
  let held = false;

  const pose = () => poseAt(elapsed / rotationPeriod, yawOffset, pitchOffset);

  return {
    advance(secondsDelta: number) {
      if (autoRotate && !held) {
        elapsed += secondsDelta;
        pitchOffset *= Math.exp(-4 * secondsDelta);
      }

      return pose();
    },
    grab() {
      held = true;
    },
    drag(dx: number, dy: number) {
      yawOffset += dx * dragSensitivity;

      const current = pose();
      const nextPitch = Math.max(-maxTilt, Math.min(maxTilt, current.pitch + dy * dragSensitivity));

      pitchOffset += nextPitch - current.pitch;
    },
    release() {
      held = false;
    },
  };
};
