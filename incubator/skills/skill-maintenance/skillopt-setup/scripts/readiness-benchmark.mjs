export const EXPLORATORY_MIN = { positive: 10, val: 3, test: 3 };
export const OFFICIAL_RECOMMENDED = { positive: 20, val: 5, test: 5 };

const heldoutFloor = function heldoutFloor(positive) {
  if (positive >= OFFICIAL_RECOMMENDED.positive) {
    return OFFICIAL_RECOMMENDED.val;
  }

  return positive >= EXPLORATORY_MIN.positive ? EXPLORATORY_MIN.val : 1;
};

export const estimateSplitCounts = function estimateSplitCounts(positive) {
  if (positive <= 0) {
    return { train: 0, val: 0, test: 0 };
  }

  if (positive === 1) {
    return { train: 1, val: 0, test: 0 };
  }

  if (positive === 2) {
    return { train: 1, val: 1, test: 0 };
  }

  const initialTrain = Math.round(positive * 0.6);
  const initialVal = Math.round(positive * 0.2);
  const floor = heldoutFloor(positive);
  let val = Math.max(floor, initialVal);
  let test = Math.max(floor, positive - initialTrain - initialVal);

  if (val + test > positive - 1) {
    const availableHeldout = positive - 1;

    val = Math.floor(availableHeldout / 2);
    test = availableHeldout - val;
  }

  return { train: positive - val - test, val, test };
};

const splitCountsFor = function splitCountsFor(datasetCounts) {
  const { generated_active: active } = datasetCounts;

  if (active?.configured) {
    return active;
  }

  if (active?.exists && active.train + active.val + active.test) {
    return active;
  }

  const { generated } = datasetCounts;

  return generated.train + generated.val + generated.test
    ? generated
    : datasetCounts.estimated_split;
};

const meetsFloor = function meetsFloor(split, positiveCases, floor) {
  return positiveCases >= floor.positive && split.val >= floor.val && split.test >= floor.test;
};

const benchmarkClassification = function benchmarkClassification(
  officialFloorMet,
  exploratoryFloorMet,
) {
  if (officialFloorMet) {
    return "official-parity-candidate";
  }

  return exploratoryFloorMet ? "exploratory-candidate" : "insufficient";
};

const benchmarkBlockers = function benchmarkBlockers(split, positiveCases) {
  const blockers = [];

  for (const [actual, minimum, label] of [
    [positiveCases, OFFICIAL_RECOMMENDED.positive, "active positive"],
    [split.val, OFFICIAL_RECOMMENDED.val, "validation"],
    [split.test, OFFICIAL_RECOMMENDED.test, "test"],
  ]) {
    if (actual < minimum) {
      blockers.push(`needs ${minimum}+ ${label} cases; found ${actual}`);
    }
  }

  return blockers;
};

export const benchmarkQuality = function benchmarkQuality(datasetCounts) {
  const split = splitCountsFor(datasetCounts);
  const splitPositive = Number(split.positive);

  const positiveCases = Number.isFinite(splitPositive)
    ? splitPositive
    : datasetCounts.eval_positive;

  const officialFloorMet = meetsFloor(split, positiveCases, OFFICIAL_RECOMMENDED);
  const exploratoryFloorMet = meetsFloor(split, positiveCases, EXPLORATORY_MIN);

  return {
    classification: benchmarkClassification(officialFloorMet, exploratoryFloorMet),
    officialFloorMet,
    exploratoryFloorMet,
    splitCounts: split,
    activePositiveCases: positiveCases,
    sourcePositiveCases: datasetCounts.eval_positive,
    activeSplitCounts: datasetCounts.generated_active || null,
    fullSplitCounts: datasetCounts.generated || null,
    thresholds: {
      exploratoryMinimum: EXPLORATORY_MIN,
      officialRecommended: OFFICIAL_RECOMMENDED,
    },
    positiveWithDeterministicAssertions: datasetCounts.positive_with_deterministic_assertions || 0,
    positiveWithVisualAssertions: datasetCounts.positive_with_visual_assertions || 0,
    positiveWithFixtures: datasetCounts.positive_with_fixtures || 0,
    positiveWithExpectedArtifacts: datasetCounts.positive_with_expected_artifacts || 0,
    blockers: benchmarkBlockers(split, positiveCases),
  };
};
