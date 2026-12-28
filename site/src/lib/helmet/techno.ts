import { loopBeats, loopSeconds } from "./phrase";

const beatSeconds = loopSeconds / loopBeats;
const stepSeconds = beatSeconds / 4;
const tau = 2 * Math.PI;

const bassAt = (beat: number, slot: number, u: number) => {
  let pitch = 98;

  if (slot === 14) {
    pitch = 116.54;
  } else if (beat >= 16 && slot === 7) {
    pitch = 147;
  }

  const stab = Math.tanh(3 * Math.sin(tau * pitch * u + 2 * Math.sin(tau * pitch * 2 * u)));
  const accent = slot === 3 || slot === 6 || slot === 11 || slot === 14;

  return stab * Math.exp(-35 * u) * (accent ? 0.27 : 0.09);
};

const mixAt = (beats: number, slot: number, u: number, high: number) => {
  const beat = Math.floor(beats);
  const t = (beats - beat) * beatSeconds;

  // Integrate an exponential pitch dive into a saturated 49 Hz tail.
  const phase = tau * (49 * t + 3.2 * (1 - Math.exp(-65 * t)));
  const kick = Math.tanh(4 * Math.sin(phase) * Math.exp(-12 * t)) * (1 - t / beatSeconds);
  const hat = high * Math.exp(-(slot % 4 === 2 ? 38 : 145) * u);
  const clap = beat % 2 === 1 ? high * Math.exp(-32 * t) : 0;
  const roll = beat % 8 === 7 && slot >= 14;
  const hit = roll ? Math.sin(tau * 82 * u) * Math.exp(-36 * u) : 0;

  return 0.74 * kick + 0.12 * hat + 0.14 * clap + bassAt(beat, slot, u) + 0.45 * hit;
};

// Six bars at 160 BPM. Render once on opt-in, independent of GPU frame pacing.
export const renderTechno = (data: Float32Array, rate: number) => {
  let seed = 937;
  let previous = 0;

  for (let i = 0; i < data.length; i += 1) {
    const beats = i / (rate * beatSeconds);
    const step = Math.floor(beats * 4);
    const slot = step % 16;
    const u = (beats * 4 - step) * stepSeconds;
    seed = (seed * 16_807) % 2_147_483_647;
    const noise = seed / 1_073_741_824 - 1;
    const high = noise - previous;
    previous = noise;

    const mix = mixAt(beats, slot, u, high);
    const fade = Math.min(1, u * 1500, (stepSeconds - u) * 1500);
    data[i] = 0.72 * Math.tanh(mix * 1.6) * fade;
  }
};
