// Use a shorter window to shed load than to increase the pixel budget.
export const createResolution = (): ((width: number, dpr: number, delta: number) => number) => {
  let ratio: number | undefined;
  let samples = 0;
  let elapsed = 0;

  return (width, dpr, delta) => {
    const ceiling = Math.min(dpr, 2);
    // Give high-density displays a crisp first frame before pacing data is available.
    ratio = Math.min(ratio ?? 1.5, ceiling);

    if (delta > 0) {
      samples += 1;
      // A single shader compilation stall should not soften the following frames.
      elapsed += Math.min(delta, 0.05);
    }

    if (samples >= 24 && elapsed / samples > 1 / 38) {
      // Reserve sub-CSS rendering for sustained pressure below 25 fps.
      const floor = elapsed / samples > 1 / 25 ? 0.75 : 1;
      // Only the sustained fast-frame path may raise the resolution.
      ratio = Math.min(ratio, Math.max(floor, ratio - 0.25));
      samples = 0;
      elapsed = 0;
    } else if (samples >= 60) {
      if (elapsed / samples < 1 / 54) {
        ratio = Math.min(ceiling, ratio + 0.25);
      }

      samples = 0;
      elapsed = 0;
    }

    return Math.max(1, Math.min(1024, Math.round(width * Math.min(ceiling, ratio))));
  };
};
