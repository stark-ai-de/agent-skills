const serializeState = (value) => JSON.stringify(value);

export const copy = (value) => JSON.parse(serializeState(value));

export const requireState = (condition, message) => {
  if (!condition) {
    throw new TypeError(message);
  }
};

const stable = (value) => {
  if (Array.isArray(value)) {
    return value.map(stable);
  }

  if (value !== null && Object(value) === value) {
    return Object.fromEntries(
      Object.keys(value)
        .toSorted()
        .map((key) => [key, stable(value[key])]),
    );
  }

  return value;
};

export const equal = (a, b) => serializeState(stable(a)) === serializeState(stable(b));

export const withoutRevision = function withoutRevision(report) {
  const value = copy(report);
  delete value.editing;

  return value;
};
