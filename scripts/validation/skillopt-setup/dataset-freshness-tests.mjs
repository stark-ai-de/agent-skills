import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { checkItemMutations } from "./dataset-item-freshness.mjs";
import {
  caseText,
  negativeCaseText,
  seedRepository,
  skillName,
  skillText,
} from "./dataset-freshness-fixtures.mjs";
import { providerTestEnv } from "./readiness-command.mjs";

const prepareSplit = (tempRepo, skillRoot) => {
  const result = spawnSync(
    process.execPath,
    [
      path.join(skillRoot, "scripts/prepare-skillopt-split.mjs"),
      "--skill",
      skillName,
      "--seed",
      "42",
      "--json",
    ],
    { cwd: tempRepo, encoding: "utf-8", timeout: 30_000 },
  );

  if (result.status !== 0) {
    throw new Error(
      `freshness split preparation failed: ${result.status}\n${result.stdout}\n${result.stderr}`,
    );
  }
};

const checkNegativeSources = ({ casesDir, activationPath, readiness, prepare, writeFile }) => {
  writeFile(
    path.join(casesDir, "negative-0.md"),
    `${negativeCaseText(0)}\nChanged activation source.\n`,
  );
  let current = readiness().parsed.datasetFreshness;

  if (
    current?.status !== "refresh_required" ||
    !current.blockers.some((blocker) => blocker.includes("activation source hash is stale"))
  ) {
    throw new Error("changed activation source hash did not invalidate generated negative proof");
  }

  writeFile(path.join(casesDir, "negative-0.md"), negativeCaseText(0));

  const activationItems = JSON.parse(fs.readFileSync(activationPath, "utf-8"));
  activationItems[0].case_path = "stale/negative-path.md";
  writeFile(activationPath, `${JSON.stringify(activationItems, null, 2)}\n`);
  current = readiness().parsed.datasetFreshness;

  if (!current.blockers.some((blocker) => blocker.includes("activation case path is stale"))) {
    throw new Error("stale activation case path did not invalidate generated negative proof");
  }

  prepare();
};

const checkNegativeMembership = ({ casesDir, readiness, prepare, writeFile }) => {
  writeFile(path.join(casesDir, "negative-added.md"), negativeCaseText("added"));
  const current = readiness().parsed.datasetFreshness;

  if (!current.blockers.some((blocker) => blocker.includes("missing current negative cases"))) {
    throw new Error("added activation case did not invalidate generated negative IDs");
  }

  fs.rmSync(path.join(casesDir, "negative-added.md"));
  fs.rmSync(path.join(casesDir, "negative-1.md"));
  const removed = readiness().parsed.datasetFreshness;

  if (
    !removed.blockers.some((blocker) =>
      blocker.includes("activation split contains stale or unexpected cases"),
    )
  ) {
    throw new Error("removed activation case did not invalidate generated negative IDs");
  }

  writeFile(path.join(casesDir, "negative-1.md"), negativeCaseText(1));
  prepare();
};

const checkPositiveSources = ({ casesDir, readiness, prepare, writeFile }) => {
  writeFile(path.join(casesDir, "case-0.md"), `${caseText(0)}\nChanged source.\n`);
  let current = readiness().parsed.datasetFreshness;

  if (
    current?.status !== "refresh_required" ||
    !current.blockers.some((blocker) => blocker.includes("source hash is stale"))
  ) {
    throw new Error("changed eval source hash did not invalidate generated split proof");
  }

  writeFile(path.join(casesDir, "case-0.md"), caseText(0));
  writeFile(path.join(casesDir, "case-added.md"), caseText("added"));
  current = readiness().parsed.datasetFreshness;

  if (!current.blockers.some((blocker) => blocker.includes("missing current positive cases"))) {
    throw new Error("added eval case did not invalidate generated split IDs");
  }

  fs.rmSync(path.join(casesDir, "case-added.md"));
  fs.rmSync(path.join(casesDir, "case-7.md"));
  current = readiness().parsed.datasetFreshness;

  if (!current.blockers.some((blocker) => blocker.includes("stale or unexpected cases"))) {
    throw new Error("removed eval case did not invalidate generated split IDs");
  }

  writeFile(path.join(casesDir, "case-7.md"), caseText(7));
  prepare();
};

const checkInitialProof = ({ tempRepo, skillPath, readiness, prepare, writeFile }) => {
  writeFile(skillPath, `${skillText}\nChanged skill.\n`);
  let current = readiness().parsed.datasetFreshness;

  if (!current.blockers.some((blocker) => blocker.includes("initial skill checksum is stale"))) {
    throw new Error("changed SKILL.md did not invalidate the initial skill checksum");
  }

  writeFile(skillPath, skillText);
  prepare();
  writeFile(
    path.join(tempRepo, ".agents/skillopt-work", skillName, "initial/skill-body.md"),
    "tampered body\n",
  );
  current = readiness().parsed.datasetFreshness;

  if (!current.blockers.some((blocker) => blocker.includes("initial skill body is stale"))) {
    throw new Error("tampered initial skill body did not invalidate freshness proof");
  }
};

const checkStrictSplitFiles = ({ splitRoot, readiness, prepare, writeFile }) => {
  prepare();
  fs.rmSync(path.join(splitRoot, "test/items.json"));
  let strict = readiness(true);

  if (
    strict.result.status === 0 ||
    !strict.parsed.trainingBlockers.some((blocker) => blocker.includes("missing test/items.json"))
  ) {
    throw new Error("strict exploratory readiness accepted a missing test split");
  }

  prepare();
  writeFile(path.join(splitRoot, "val/items.json"), "{not-json}\n");
  strict = readiness(true);

  if (
    strict.result.status === 0 ||
    !strict.parsed.trainingBlockers.some((blocker) =>
      blocker.includes("val/items.json is not a JSON array"),
    )
  ) {
    throw new Error("strict exploratory readiness accepted a malformed validation split");
  }

  prepare();

  for (const name of ["train", "val", "test"]) {
    writeFile(path.join(splitRoot, name, "items.json"), "[]\n");
  }

  strict = readiness(true);

  if (
    strict.result.status === 0 ||
    !strict.parsed.trainingBlockers.includes("active split needs at least one training case")
  ) {
    throw new Error("strict exploratory readiness accepted an empty active split");
  }
};

const checkStrictItem = ({ splitRoot, readiness, prepare, writeFile }) => {
  prepare();

  const splitWithItem = ["train", "val", "test"].find((name) => {
    const items = JSON.parse(fs.readFileSync(path.join(splitRoot, name, "items.json"), "utf-8"));

    return items.length > 0;
  });

  const itemPath = path.join(splitRoot, splitWithItem, "items.json");
  const items = JSON.parse(fs.readFileSync(itemPath, "utf-8"));
  delete items[0].prompt;
  writeFile(itemPath, `${JSON.stringify(items, null, 2)}\n`);
  const strict = readiness(true);

  if (
    strict.result.status === 0 ||
    !strict.parsed.trainingBlockers.some((blocker) => blocker.includes("missing required fields"))
  ) {
    throw new Error("strict exploratory readiness accepted an item with missing required fields");
  }
};

export const validateGeneratedDataFreshnessAndRunnability = (input) => {
  const tempRepo = fs.mkdtempSync(path.join(os.tmpdir(), "skillopt-data-freshness-"));
  const work = path.join(tempRepo, ".agents/skillopt-work", skillName);

  const context = {
    ...input,
    tempRepo,
    skillPath: path.join(tempRepo, "incubator/skills", skillName, "SKILL.md"),
    casesDir: path.join(tempRepo, "skill-evals", skillName, "cases"),
    splitRoot: path.join(work, "data"),
    activationPath: path.join(work, "activation/negative-cases.json"),
    prepare: () => prepareSplit(tempRepo, input.skillRoot),
    readiness: (strict = false) =>
      input.runReadinessJson(tempRepo, skillName, "codex-cli-all", {
        extraArgs: strict ? ["--strict-training-ready"] : [],
        env: providerTestEnv(),
      }),
  };

  try {
    seedRepository(context);

    const initialReadiness = context.readiness().parsed;

    if (initialReadiness.datasetFreshness?.status !== "matched") {
      throw new Error("freshly generated split and initial skill proof did not match source state");
    }

    const expectedBypasses = [
      "provider-backed target rollout",
      "provider-backed semantic judging",
      "provider-backed reflection",
      "provider-backed patch aggregation",
      "provider-backed patch ranking",
      "provider-backed slow update (keep optimizer.use_slow_update disabled in codex-cli-all)",
      "provider-backed meta skill (keep optimizer.use_meta_skill disabled in codex-cli-all)",
    ];

    if (
      JSON.stringify(initialReadiness.upstreamBehaviorBypassed) !== JSON.stringify(expectedBypasses)
    ) {
      throw new Error("codex-cli-all readiness omitted its provider-backed behavior differences");
    }

    checkItemMutations(context);
    checkNegativeSources(context);
    checkNegativeMembership(context);
    checkPositiveSources(context);
    checkInitialProof(context);
    checkStrictSplitFiles(context);
    checkStrictItem(context);
  } finally {
    fs.rmSync(tempRepo, { recursive: true, force: true });
  }
};
