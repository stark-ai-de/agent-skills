import { duration, phrase } from "./phrase";

// Draw once per loop, never per repaint: holding still and resizing do not re-roll the effects.
const effectWindows = (seed: number, cycle: number) => {
  let state = 1 + ((Math.abs(Math.trunc(seed)) + cycle * 104_729) % 2_147_483_646);

  const rand = () => {
    state = (state * 48_271) % 2_147_483_647;

    return state / 2_147_483_647;
  };

  const swap = rand() < 0.48;

  return {
    cut: 0.83 + rand() * 0.32,
    offset: rand() * 0.22 - 0.11,
    scatter: rand(),
    glyphStart: (swap ? 6.68 : 1.04) + rand() * 0.22,
    polyStart: (swap ? 1.09 : 6.64) + rand() * 0.19,
    reverse: rand() < 0.5 ? -1 : 1,
    echo: 4.29 + rand() * 0.27,
    lens: rand() * 1.25,
  };
};

const magnification = ({ time, band, q, split }: ReturnType<typeof phrase>) => {
  const pulse = (at: number, width: number) => Math.exp(-(((time - at) / width) ** 2));
  const safe = band(0.32, 9.24, 0.31);

  // Drive in on the profile; pull back before the blade tips swing toward camera.
  return (
    0.966 +
    0.035 * Math.sin(q * 2) +
    safe *
      (0.046 * pulse(1.65, 0.23) +
        0.235 * pulse(2.52, 0.42) -
        0.227 * split +
        0.069 * pulse(5.14, 0.33) +
        0.161 * pulse(7.97, 0.45))
  );
};

const exposure = (cue: ReturnType<typeof phrase>, a: ReturnType<typeof effectWindows>) => {
  const { time, band, split, burn, scan } = cue;
  const jab = (at: number, width: number) => band(at, at + width, 0.056);
  const safe = band(0.32, 9.24, 0.31);
  const glyph = band(a.glyphStart, a.glyphStart + 0.5, 0.115);
  const poly = band(a.polyStart, a.polyStart + 0.59, 0.15);
  const heat = band(1.86 + a.offset, 2.77 + a.offset, 0.245);
  const cell = band(2.94, 4.35, 0.35);
  const negative = band(4.96, 6.34, 0.36);

  const acid = Math.max(
    jab(5.03 + a.offset, 0.16),
    jab(5.51 + a.offset, 0.095),
    jab(6.11 + a.offset, 0.205),
  );

  const error = Math.max(
    jab(a.cut, 0.14),
    jab(1.72, 0.1),
    jab(2.77 + a.offset, 0.13),
    jab(a.echo, 0.19),
    acid,
    jab(6.56, 0.12),
    jab(7.43 + a.offset, 0.12),
    jab(8.67 + a.offset, 0.11),
  );

  const glass = band(0.42, 2.89, 0.4) * (1 - glyph * 0.88);

  return {
    time,
    glass,
    heat,
    acid,
    glyph,
    error,
    poly,
    split,
    cell,
    negative,
    burn,
    scan,
    zoom: magnification(cue),
    jitter: a.scatter * safe,
    shift: a.offset * safe,
    sweep: a.reverse,
    lensPhase: a.lens * safe,
    spores: Math.max(split * 0.85, band(7.63, 8.13, 0.37)),
  };
};

export const createScore = (seed: number): ((delta: number) => Effects) => {
  let cycle = 0;
  let windows = effectWindows(seed, cycle);
  let seconds = 0;

  return (delta: number) => {
    seconds += delta;

    const tick = seconds / duration;
    const next = Math.floor(tick + 1e-10);
    const phase = Math.max(0, tick - next);

    if (cycle !== next) {
      cycle = next;
      windows = effectWindows(seed, cycle);
    }

    return { phase, ...exposure(phrase(phase), windows) };
  };
};

export type Effects = ReturnType<typeof exposure> & { phase: number };
