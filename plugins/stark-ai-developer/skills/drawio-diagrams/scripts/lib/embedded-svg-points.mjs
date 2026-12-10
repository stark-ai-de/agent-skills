import { svgNumber } from "./embedded-svg-paint.mjs";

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

export const svgHasBounds = (attrs) => {
  const viewBox = String(attrs.viewBox || attrs.viewbox || "")
    .trim()
    .split(/[\s,]+/u)
    .map(Number);

  return (
    (viewBox.length === 4 &&
      viewBox.every(Number.isFinite) &&
      viewBox.slice(2).every((dimension) => dimension > 0)) ||
    (svgNumber(attrs.width) > 0 && svgNumber(attrs.height) > 0)
  );
};

export const svgPathEndpoint = (command, numbers, origin, point) => {
  switch (command) {
    case "m":
    case "l":
    case "t": {
      return point(numbers[0], numbers[1]);
    }

    case "h": {
      return [point(numbers[0], 0)[0], origin[1]];
    }

    case "v": {
      return [origin[0], point(0, numbers[0])[1]];
    }

    case "a": {
      return point(numbers[5], numbers[6]);
    }

    default: {
      return null;
    }
  }
};

export const svgPathReader = (data) => {
  const numberPattern = /[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[Ee][-+]?\d+)?/uy;
  const arcFlagPattern = /[01]/uy;
  let index = 0;

  const skipWhitespace = () => {
    while (index < data.length && /\s/u.test(data[index])) {
      index += 1;
    }
  };

  const consumeSeparator = (allowComma) => {
    skipWhitespace();

    if (data[index] === ",") {
      if (!allowComma) {
        return false;
      }

      index += 1;
      skipWhitespace();
    }

    return true;
  };

  const consumeParameters = (command, parameterCount, groupCount) => {
    const numbers = [];

    for (let parameter = 0; parameter < parameterCount; parameter += 1) {
      if (!consumeSeparator(parameter + groupCount > 0)) {
        return null;
      }

      const pattern =
        command === "a" && [3, 4].includes(parameter) ? arcFlagPattern : numberPattern;

      pattern.lastIndex = index;
      const match = pattern.exec(data);
      const number = Number(match?.[0]);

      if (!Number.isFinite(number)) {
        return null;
      }

      numbers.push(number);
      index = pattern.lastIndex;
    }

    return numbers;
  };

  return {
    skipWhitespace,
    consumeParameters,
    done: () => index >= data.length,
    peek: () => data[index],
    advance: () => {
      index += 1;
    },
  };
};
