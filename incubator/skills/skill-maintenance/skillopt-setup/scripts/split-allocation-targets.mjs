import { EXPLORATORY_MIN, OFFICIAL_RECOMMENDED } from "./readiness-benchmark.mjs";

export const heldoutFloorFor = function heldoutFloorFor(itemCount) {
  if (itemCount >= OFFICIAL_RECOMMENDED.positive) {
    return OFFICIAL_RECOMMENDED.val;
  }

  if (itemCount >= EXPLORATORY_MIN.positive) {
    return EXPLORATORY_MIN.val;
  }

  return itemCount >= 3 ? 1 : 0;
};

export const targetSplitCounts = function targetSplitCounts(n, ratios) {
  if (n === 0) {
    return { train: 0, val: 0, test: 0 };
  }

  if (n === 1) {
    return { train: 1, val: 0, test: 0 };
  }

  if (n === 2) {
    return { train: 1, val: 1, test: 0 };
  }

  const initialTrain = Math.round(n * ratios.train);
  let valCount = Math.round(n * ratios.val);
  let testCount = n - initialTrain - valCount;
  const heldoutFloor = heldoutFloorFor(n);

  valCount = Math.max(heldoutFloor, valCount);
  testCount = Math.max(heldoutFloor, testCount);

  if (valCount + testCount > n - 1) {
    const availableHeldout = n - 1;
    valCount = Math.floor(availableHeldout / 2);
    testCount = availableHeldout - valCount;
  }

  return { train: n - valCount - testCount, val: valCount, test: testCount };
};
