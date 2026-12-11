const paethPredictor = (left, up, upperLeft) => {
  const estimate = left + up - upperLeft;
  const leftDistance = Math.abs(estimate - left);
  const upDistance = Math.abs(estimate - up);
  const upperLeftDistance = Math.abs(estimate - upperLeft);

  if (leftDistance <= upDistance && leftDistance <= upperLeftDistance) {
    return left;
  }

  return upDistance <= upperLeftDistance ? up : upperLeft;
};

const predictors = new Map([
  [0, () => 0],
  [1, (left) => left],
  [2, (_left, up) => up],
  [3, (left, up) => Math.floor((left + up) / 2)],
  [4, paethPredictor],
]);

export const reconstructPngRow = (filter, encoded, previous, stride) => {
  const predict = predictors.get(filter);

  if (!predict) {
    throw new Error(`unsupported PNG row filter ${filter}`);
  }

  const row = Buffer.alloc(encoded.length);

  for (const [x, byte] of encoded.entries()) {
    const left = row[x - stride] ?? 0;
    const up = previous[x] ?? 0;
    const upperLeft = previous[x - stride] ?? 0;
    row[x] = (byte + predict(left, up, upperLeft)) % 256;
  }

  return row;
};
