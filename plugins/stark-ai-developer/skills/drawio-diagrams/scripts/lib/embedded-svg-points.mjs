export const svgPointPairs = function svgPointPairs(value) {
  const numbers = [
    ...String(value || "").matchAll(/[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[Ee][-+]?\d+)?/gu),
  ].map((match) => Number(match[0]));

  if (numbers.length % 2 || numbers.some((number) => !Number.isFinite(number))) {
    return [];
  }

  return Array.from({ length: numbers.length / 2 }, (_, index) => [
    numbers[index * 2],
    numbers[index * 2 + 1],
  ]);
};

export const svgPointsHaveArea = function svgPointsHaveArea(points) {
  if (!points.length) {
    return false;
  }

  const [origin] = points;

  const direction = points
    .slice(1)
    .find((point) => point[0] !== origin[0] || point[1] !== origin[1]);

  if (!direction) {
    return false;
  }

  const first = [direction[0] - origin[0], direction[1] - origin[1]];

  return points
    .slice(1)
    .some((point) => first[0] * (point[1] - origin[1]) !== first[1] * (point[0] - origin[0]));
};
