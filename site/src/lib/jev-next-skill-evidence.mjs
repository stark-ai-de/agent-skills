/** @type {("all" | "skill" | "none")[]} */
export const CATEGORIES = ["all", "skill", "none"];

/**
 * @template T
 * @param {T[]} observed - Members recorded by the report.
 * @param {T[]} expected - Required members.
 */
export const sameMembers = (observed, expected) =>
  Array.isArray(observed) &&
  Array.isArray(expected) &&
  observed.length === expected.length &&
  new Set(observed).size === observed.length &&
  observed.every((item) => expected.includes(item));

/**
 * @param {Record<string, string>} observed - Recorded source digests.
 * @param {Record<string, string>} expected - Reviewed source digests.
 */
export const sameSourceDigests = (observed, expected) =>
  Boolean(observed) &&
  Boolean(expected) &&
  sameMembers(Object.keys(observed), Object.keys(expected)) &&
  Object.entries(observed).every(
    ([file, hash]) => /^[a-f0-9]{64}$/u.test(hash) && expected[file] === hash,
  );

/** @param {number[]} values - Validated observations. */
export const median = (values) => {
  const sorted = values.toSorted((left, right) => left - right);
  const center = Math.floor(sorted.length / 2);

  return sorted.length % 2 === 1 ? sorted[center] : (sorted[center - 1] + sorted[center]) / 2;
};

/**
 * @param {unknown} observed - Flag from evidence that may be malformed at runtime.
 * @param {boolean} expected - Required exact boolean value.
 */
export const matchesFlag = (observed, expected) => observed === expected;
