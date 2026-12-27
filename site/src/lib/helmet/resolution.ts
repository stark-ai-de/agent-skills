// Use a shorter window to shed load than to increase the pixel budget.
export const createResolution = (): ((width: number, dpr: number, delta: number) => number) => {
  let ratio = 1;
  let samples = 0;
  let elapsed = 0;

  return (width, dpr, delta) => {
    const ceiling = Math.min(dpr, 2);
    ratio = Math.min(ratio, ceiling);

    if (delta > 0) {
      samples += 1;
      elapsed += delta;
    }

    if (samples >= 24 && elapsed / samples > 1 / 38) {
      ratio = Math.max(0.75, ratio - 0.25);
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
