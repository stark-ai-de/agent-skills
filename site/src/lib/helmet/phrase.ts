// The physical turn and the optical score sample this choreography independently.
export const duration = 9.6;

const smooth = (a: number, b: number, t: number) => {
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)));

  return x * x * (3 - 2 * x);
};

interface Phrase {
  time: number;
  band: (left: number, right: number, feather: number) => number;
  q: number;
  split: number;
  scan: number;
  burn: number;
}

export const phrase = (phase: number): Phrase => {
  const time = phase * duration;

  const band = (left: number, right: number, feather: number) =>
    smooth(left - feather, left, time) * (1 - smooth(right, right + feather, time));

  return {
    time,
    band,
    q: phase * Math.PI * 2,
    split: band(3.41, 3.98, 0.59),
    scan: band(4.8, 6.6, 0.36),
    burn: band(7.62, 8.48, 0.33),
  };
};
