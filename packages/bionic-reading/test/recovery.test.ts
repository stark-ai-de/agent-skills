import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { inspectInstallation, planInstallation } from "../src/install/installer.js";
import { recordRecovery } from "../src/install/recovery-journal.js";
import type { Target } from "../src/install/target-types.js";

test("doctor identifies interrupted effects and preserves later edits during diagnosis", async () => {
  const configRoot = await mkdtemp(path.join(tmpdir(), "bionic-recovery-"));

  const selected: Target = {
    agent: "codex",
    version: "0.172.0",
    configRoot,
    scope: "user",
    evidence: ["explicit"],
  };

  const prepared = await planInstallation({ workflow: "setup", target: selected });
  const recovery = await recordRecovery(prepared);

  const instruction = prepared.execution.find(
    (item) => item.kind === "write-file" && item.path.endsWith("AGENTS.md"),
  );

  assert.ok(instruction && instruction.kind === "write-file" && instruction.after);
  await writeFile(instruction.path, instruction.after);
  const interrupted = await inspectInstallation(selected);
  assert.equal(interrupted.conflicts[0]?.code, "recovery-required");
  assert.ok(
    interrupted.nextActions.some(
      (action) =>
        action.includes(instruction.path) && action.includes("matches the planned change"),
    ),
  );
  assert.ok(interrupted.nextActions.some((action) => action.includes("pre-operation state")));
  await writeFile(instruction.path, "Private later edit");
  const changed = await inspectInstallation(selected);
  assert.ok(changed.nextActions.some((action) => action.includes("differs from both")));
  assert.doesNotMatch(JSON.stringify(changed), /Private later edit/u);
  const plan = await planInstallation({ workflow: "setup", target: selected });
  assert.equal(plan.publicPlan.conflicts[0]?.code, "recovery-required");
  assert.deepEqual(plan.execution, []);
  assert.equal(await readFile(instruction.path, "utf-8"), "Private later edit");
  await rm(recovery);
});
