import fs from "node:fs";
import path from "node:path";

import { skillName } from "./dataset-freshness-fixtures.mjs";

const mutatePositiveItem = ({ splitRoot, writeFile }, id, patch) => {
  for (const splitName of ["train", "val", "test"]) {
    const itemFile = path.join(splitRoot, splitName, "items.json");
    const splitItems = JSON.parse(fs.readFileSync(itemFile, "utf-8"));
    const target = splitItems.find((item) => item.id === `${skillName}/${id}`);

    if (!target) {
      continue;
    }

    Object.assign(target, patch);
    writeFile(itemFile, `${JSON.stringify(splitItems, null, 2)}\n`);

    return;
  }

  throw new Error(`freshness mutation target not found: ${id}`);
};

const cases = [
  {
    id: "case-0",
    patch: { visual_assertions: [], workspace_policy: "text-only" },
    blocker: "visual_assertions is stale",
    requireTrainingBlock: true,
    message: "removed visual assertions did not invalidate dataset freshness and training proof",
  },
  {
    id: "case-1",
    patch: { skill_name: "wrong-skill" },
    blocker: "skill_name is stale",
    requireTrainingBlock: false,
    message: "mutated skill_name did not invalidate dataset freshness",
  },
  {
    id: "case-2",
    patch: { deterministic_assertions: [] },
    blocker: "deterministic_assertions is stale",
    requireTrainingBlock: false,
    message: "removed deterministic assertions did not invalidate dataset freshness",
  },
];

const assertMutationBlocked = ({ datasetFreshness, trainingReadiness }, fixture) => {
  if (
    datasetFreshness?.status !== "refresh_required" ||
    !datasetFreshness.blockers.some((blocker) => blocker.includes(fixture.blocker)) ||
    (fixture.requireTrainingBlock && trainingReadiness !== "blocked")
  ) {
    throw new Error(fixture.message);
  }
};

export const checkItemMutations = (context) => {
  for (const fixture of cases) {
    mutatePositiveItem(context, fixture.id, fixture.patch);
    assertMutationBlocked(context.readiness().parsed, fixture);
    context.prepare();
  }
};
