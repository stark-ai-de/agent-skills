import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  writeGroupedFixture,
  writeRedistributionFixture,
  writeSingleVisualFixture,
} from "./grouped-floor-fixtures.mjs";
import { validateInvalidSplitInputs } from "./invalid-split-inputs.mjs";
import { readJson } from "./prepared-split.mjs";

const invalidNumericArgs = [
  ["--seed", "1.5"],
  ["--seed", "4294967296"],
  ["--seed", ""],
  ["--seed"],
  ["--train", "-1"],
  ["--val", "0"],
  ["--test", "NaN"],
];

const runSplit = ({ tempRepo, splitScript, skillName }, args = ["--seed", "42"]) =>
  spawnSync(process.execPath, [splitScript, "--skill", skillName, ...args, "--json"], {
    cwd: tempRepo,
    encoding: "utf-8",
    timeout: 30_000,
  });

const assertSuccess = (label, { status, stdout, stderr }) => {
  if (status !== 0) {
    throw new Error(`${label} split failed: ${status}\n${stdout}\n${stderr}`);
  }
};

const checkNumericArgs = (context) => {
  for (const args of invalidNumericArgs) {
    const { status, stdout, stderr } = runSplit(context, args);

    if (status !== 2) {
      throw new Error(
        `invalid split arguments ${args.join(" ")} exited ${status}: ${stdout}\n${stderr}`,
      );
    }
  }
};

const checkFloors = (context) => {
  writeGroupedFixture(context);

  const first = runSplit(context);

  assertSuccess("group floor", first);

  const { counts } = JSON.parse(first.stdout);

  if (counts.train < 1 || counts.val < 5 || counts.test < 5) {
    throw new Error(
      `group-aware allocation missed feasible 5/5 heldout floors: ${JSON.stringify(counts)}`,
    );
  }

  const repeated = runSplit(context);

  if (repeated.status !== 0 || repeated.stdout !== first.stdout) {
    throw new Error(
      "group-aware official-floor allocation was not deterministic for the same seed",
    );
  }

  checkNumericArgs(context);
};

const heldoutItems = ({ tempRepo, skillName }, split) =>
  readJson(tempRepo, ".agents/skillopt-work", skillName, "data", split, "items.json");

const checkVisualRedistribution = (context) => {
  writeRedistributionFixture(context);
  assertSuccess("visual redistribution", runSplit(context));

  for (const split of ["val", "test"]) {
    const items = heldoutItems(context, split);

    if (!items.some((item) => item.visual_assertions.length > 0)) {
      throw new Error(`visual DP adversary left ${split} without a visual case`);
    }

    if (items.length < 3) {
      throw new Error(`visual DP adversary broke the exploratory floor for ${split}`);
    }
  }
};

const checkSingleVisualGroup = (context) => {
  writeSingleVisualFixture(context);
  assertSuccess("single visual group", runSplit(context));

  const heldout = ["val", "test"].map((split) => heldoutItems(context, split));
  const visual = heldout.filter((items) => items.some((item) => item.visual_assertions.length > 0));

  if (heldout.some((items) => items.length < 3) || visual.length !== 1) {
    throw new Error(
      "single visual group allocation did not maximize feasible heldout visual coverage",
    );
  }
};

export const validateGroupedSplitFloorsAndNumericArgs = ({ skillRoot, writeFile }) => {
  const tempRepo = fs.mkdtempSync(path.join(os.tmpdir(), "skillopt-group-floor-"));
  const splitScript = path.join(skillRoot, "scripts/prepare-skillopt-split.mjs");
  const shared = { tempRepo, splitScript, writeFile };

  try {
    checkFloors({ ...shared, skillName: "group-floor-skill" });
    checkVisualRedistribution({ ...shared, skillName: "visual-dp-adversary-skill" });
    checkSingleVisualGroup({ ...shared, skillName: "single-visual-group-skill" });
    validateInvalidSplitInputs(shared);
  } finally {
    fs.rmSync(tempRepo, { recursive: true, force: true });
  }
};
