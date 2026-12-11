import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { createActiveSplitFixture, makeItem, skillName } from "./active-split-fixture.mjs";

const readiness = (directory, skillRoot) =>
  spawnSync(
    process.execPath,
    [
      path.join(skillRoot, "scripts/check-skillopt-readiness.mjs"),
      "--skill",
      skillName,
      "--mode",
      "hybrid-codex-target",
      "--run-profile",
      "official-parity",
      "--no-codex-probe",
      "--json",
    ],
    { cwd: directory, encoding: "utf-8", timeout: 30_000 },
  );

const parseSuccess = ({ status, stdout, stderr }, label) => {
  if (status !== 0) {
    throw new Error(
      `${label} readiness smoke failed unexpectedly: ${status}\n${stdout}\n${stderr}`,
    );
  }

  return JSON.parse(stdout);
};

const hasBlocker = (result, needle) =>
  result.trainingBlockers?.some((blocker) => blocker.includes(needle));

const checkActive = (result) => {
  const { officialFloorMet, activePositiveCases, splitCounts } = result.benchmarkQuality ?? {};
  const splitPath = splitCounts?.path;

  if (officialFloorMet !== false) {
    throw new Error("active split readiness incorrectly marked official floor as met");
  }

  if (activePositiveCases !== 3) {
    throw new Error(
      `active split readiness expected 3 active positives, got ${activePositiveCases}`,
    );
  }

  if (!splitPath?.endsWith("/data-text-only")) {
    throw new Error(
      `active split readiness did not score the configured data-text-only split: ${splitPath}`,
    );
  }

  if (!hasBlocker(result, "active dataset floor")) {
    throw new Error(
      "active split readiness did not block official training on active dataset floor",
    );
  }
};

const checkStale = (fixture, run) => {
  const staleItem = makeItem(10);
  delete staleItem.split_group;
  fixture.writeTextOnlyItems("train", [staleItem]);

  if (!hasBlocker(JSON.parse(run().stdout), "missing required fields")) {
    throw new Error("readiness accepted stale split items without split_group metadata");
  }

  fixture.writeTextOnlyItems("train", [makeItem(10)]);
};

const checkCrossing = (fixture, run) => {
  const train = makeItem(10);
  const val = { ...makeItem(11), split_family: train.split_family, split_group: train.split_group };
  fixture.writeTextOnlyItems("train", [train]);
  fixture.writeTextOnlyItems("val", [val]);

  const result = JSON.parse(run().stdout);

  if (
    !hasBlocker(result, "split_group value(s) across") ||
    !hasBlocker(result, "split_family value(s) across")
  ) {
    throw new Error(
      "readiness accepted split_group/split_family leakage across heldout boundaries",
    );
  }

  fixture.writeTextOnlyItems("train", [makeItem(10)]);
  fixture.writeTextOnlyItems("val", [makeItem(11)]);
};

const checkMissing = (fixture, run) => {
  fixture.setMissingSplit();
  const result = parseSuccess(run(), "missing active split");

  if (result.benchmarkQuality?.activePositiveCases !== 0) {
    throw new Error(
      `missing active split should score zero active positives, got ${result.benchmarkQuality?.activePositiveCases}`,
    );
  }

  if (!hasBlocker(result, "configured split_dir is missing")) {
    throw new Error("missing configured split_dir did not block training readiness");
  }
};

export const validateActiveSplitDataFloor = (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "skillopt-active-split-floor-"));

  try {
    const fixture = createActiveSplitFixture(directory, context);
    const run = () => readiness(directory, context.skillRoot);

    const result = parseSuccess(run(), "active split");
    checkActive(result);

    for (const needle of [
      "SKILLOPT_OPTIMIZER_MODEL",
      "SKILLOPT_TARGET_MODEL",
      "SKILLOPT_JUDGE_MODEL",
    ]) {
      if (!hasBlocker(result, needle)) {
        throw new Error(`active split readiness did not include model pin blocker ${needle}`);
      }
    }

    checkStale(fixture, run);
    checkCrossing(fixture, run);
    checkMissing(fixture, run);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
};
