// The physical turn and the optical score sample this choreography independently.
export const duration = 27;
export const loopBeats = 24;
export const loopSeconds = 9;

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
    split: band(10.3, 11.6, 1.65),
    scan: band(5.2, 8.25, 0.65),
    burn: band(19.65, 20.95, 1.15),
  };
};
