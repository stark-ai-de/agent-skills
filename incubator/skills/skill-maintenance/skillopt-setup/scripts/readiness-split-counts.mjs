import fs from "node:fs";
import path from "node:path";
import { hasVisualAssertions, validSplitItem } from "./readiness-split-items.mjs";
import { splitCrossings } from "./readiness-split-membership.mjs";

export const readJsonArrayInfo = function readJsonArrayInfo(file) {
  if (!fs.existsSync(file)) {
    return { exists: false, valid: false, items: [] };
  }

  try {
    const data = JSON.parse(fs.readFileSync(file, "utf-8"));

    const valid = Array.isArray(data);

    return { exists: true, valid, items: valid ? data : [] };
  } catch {
    return { exists: true, valid: false, items: [] };
  }
};

export const readJsonArray = function readJsonArray(file) {
  return readJsonArrayInfo(file).items;
};

export const generatedSplitStats = function generatedSplitStats(root, skill, dirName) {
  const base = path.join(root, ".agents/skillopt-work", skill, dirName);

  const splits = ["train", "val", "test"].flatMap((split) =>
    readJsonArray(path.join(base, split, "items.json")),
  );

  return {
    exists: fs.existsSync(base),
    positive: splits.length,
    visual_assertion_cases: splits.filter((item) =>
      (item.visual_assertions || []).some((assertion) => String(assertion || "").trim()),
    ).length,
  };
};

const splitFileSummary = function splitFileSummary(splitInfo) {
  const missing = [];
  const invalid = [];

  for (const [name, info] of Object.entries(splitInfo)) {
    if (!info.exists) {
      missing.push(name);
    } else if (!info.valid) {
      invalid.push(name);
    }
  }

  return { missing_splits: missing, invalid_splits: invalid };
};

const splitItemSummary = function splitItemSummary(splitInfo) {
  const entries = Object.entries(splitInfo).flatMap(([splitName, info]) =>
    info.items.map((item) => ({ item, splitName })),
  );

  const crossing = splitCrossings(entries);

  return {
    positive: entries.length,
    positive_with_visual_assertions: entries.filter(({ item }) => hasVisualAssertions(item)).length,
    invalid_item_count: entries.filter(({ item }) => !validSplitItem(item, crossing)).length,
    cross_split_group_count: crossing.groups.size,
    cross_split_family_count: crossing.families.size,
    cross_split_fixture_count: crossing.fixtures.size,
  };
};

export const splitCountsInDir = function splitCountsInDir(root, splitDir) {
  const splitInfo = Object.fromEntries(
    ["train", "val", "test"].map((name) => [
      name,
      readJsonArrayInfo(path.join(splitDir, name, "items.json")),
    ]),
  );

  return {
    train: splitInfo.train.items.length,
    val: splitInfo.val.items.length,
    test: splitInfo.test.items.length,
    path: path.relative(root, splitDir).replaceAll("\\", "/"),
    exists: fs.existsSync(splitDir),
    ...splitFileSummary(splitInfo),
    ...splitItemSummary(splitInfo),
  };
};
