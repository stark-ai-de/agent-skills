const splitFileBlockers = function splitFileBlockers(split) {
  const blockers = [];

  if (!split.exists) {
    blockers.push(`active split directory is missing: ${split.path || "unknown"}`);
  }

  for (const name of split.missing_splits || []) {
    blockers.push(`active split is missing ${name}/items.json`);
  }

  for (const name of split.invalid_splits || []) {
    blockers.push(`active split ${name}/items.json is not a JSON array`);
  }

  return blockers;
};

export const freshnessSplitBlockers = function freshnessSplitBlockers(split) {
  const blockers = [];

  if (!split.exists) {
    blockers.push(`active split directory is missing: ${split.path}`);
  }

  if (split.missing_splits.length) {
    blockers.push(`active split is missing items.json for: ${split.missing_splits.join(", ")}`);
  }

  if (split.invalid_splits.length) {
    blockers.push(`active split has invalid JSON arrays for: ${split.invalid_splits.join(", ")}`);
  }

  return blockers;
};

const splitItemBlockers = function splitItemBlockers(split) {
  const blockers = [];

  for (const [key, message] of [
    [
      "invalid_item_count",
      (count) => `active split contains ${count} item(s) with missing required fields`,
    ],
    [
      "cross_split_group_count",
      (count) => `active split leaks ${count} split_group value(s) across train/validation/test`,
    ],
    [
      "cross_split_family_count",
      (count) => `active split leaks ${count} split_family value(s) across train/validation/test`,
    ],
    [
      "cross_split_fixture_count",
      (count) =>
        `active split leaks ${count} normalized fixture path(s) across train/validation/test`,
    ],
  ]) {
    if (split[key]) {
      blockers.push(message(split[key]));
    }
  }

  return blockers;
};

const splitSizeBlockers = function splitSizeBlockers(split, configInfo) {
  const blockers = [];

  for (const [enabled, count, message] of [
    [true, split.train, "active split needs at least one training case"],
    [
      configInfo.values.evaluation_use_gate !== "false",
      split.val,
      "active split needs at least one validation case while the evaluation gate is enabled",
    ],
    [
      configInfo.values.evaluation_eval_test !== "false",
      split.test,
      "active split needs at least one test case while test evaluation is enabled",
    ],
  ]) {
    if (enabled && count < 1) {
      blockers.push(message);
    }
  }

  return blockers;
};

export const runnableSplitBlockers = function runnableSplitBlockers(datasetCounts, configInfo) {
  const split = datasetCounts.generated_active ||
    datasetCounts.generated || {
      train: 0,
      val: 0,
      test: 0,
    };

  return [
    ...new Set([
      ...splitFileBlockers(split),
      ...splitItemBlockers(split),
      ...splitSizeBlockers(split, configInfo),
    ]),
  ];
};
