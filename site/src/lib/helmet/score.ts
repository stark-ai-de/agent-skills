import { duration, loopBeats, phrase } from "./phrase";

// Draw once per loop, never per repaint: holding still and resizing do not re-roll the effects.
const effectWindows = (seed: number, cycle: number) => {
  let state = 1 + ((Math.abs(Math.trunc(seed)) + cycle * 104_729) % 2_147_483_646);

  const rand = () => {
    state = (state * 48_271) % 2_147_483_647;

    return state / 2_147_483_647;
  };

  return {
    offset: rand() * 0.54 - 0.27,
    scatter: rand(),
    reverse: rand() < 0.5 ? -1 : 1,
    lens: rand() * 1.25,
  };
};

const cameraBeat = ({ band, q, scan, split, burn }: ReturnType<typeof phrase>) => {
  // Wrap the impact across the cut so the last frame winds into the first.
  const impact = 1 - band(1.05, 26.28, 0.68);
  const pulse = (0.5 + 0.5 * Math.cos(q * loopBeats)) ** 4;

  return {
    impact,
    pulse,
    zoom:
      0.95 +
      0.055 * Math.sin(q * 4) +
      0.16 * impact +
      0.038 * pulse +
      0.13 * scan -
      0.227 * split +
      0.08 * burn,
  };
};

const exposure = (cue: ReturnType<typeof phrase>, a: ReturnType<typeof effectWindows>) => {
  const { time, band, split, burn, scan } = cue;
  const safe = band(0.9, 25.9, 0.8);

  const local = (start: number, end: number, fade: number) =>
    band(start + a.offset, end + a.offset, fade);

  // A fixed close-up on the return turn, clear of the randomized glitches.
  // Return to fitted framing before the faceted mesh gives way to ASCII.
  const closeUp = band(22.54, 22.86, 0.14);
  const facets = band(22.47, 22.93, 0.16);
  const assemble = band(23.05, 23.52, 0.55);
  const glyph = Math.max(local(14.35, 17.15, 1.15), assemble);
  const acid = local(7.36, 7.61, 0.17);
  const { impact, pulse, zoom } = cameraBeat(cue);
  const returnDust = band(21.3, 22.45, 1.5);

  return {
    time,
    closeUp,
    facets,
    assemble,
    awake: 1 - band(24.35, 25.13, 0.33),
    pulse,
    glass: Math.max(band(1.28, 2.15, 0.32), band(8.65, 9.62, 0.85), band(22.4, 22.83, 0.22)),
    panels: band(17.91, 19.65, 0.35),
    wipe: time >= 20 ? 0 : Math.max(0, (time - 17.56) / 2.44),
    heat: band(2.05, 3.6, 0.45),
    acid,
    glyph,
    error: Math.max(
      acid,
      band(0.82, 1.02, 0.16),
      band(25.65, 25.86, 0.14),
      local(12.81, 12.93, 0.12),
      local(21.04, 21.2, 0.14),
    ),
    poly: Math.max(impact, facets, local(12.95, 13.65, 0.27)),
    split,
    cell: band(10.1, 11.9, 0.74),
    negative: local(7.14, 7.83, 0.45),
    burn: Math.max(burn, impact),
    scan,
    zoom,
    jitter: a.scatter * safe,
    shift: a.offset * safe,
    sweep: a.reverse,
    lensPhase: a.lens * safe,
    spores: Math.max(split * 0.65, glyph * 0.46, returnDust),
    trail: Math.max(band(18.9, 22.6, 1.35), 0.5 * band(10.45, 11.3, 1.2)),
    scatter: returnDust * (1 - band(22.42, 24, 0.35)),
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
