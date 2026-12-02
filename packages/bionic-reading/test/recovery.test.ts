import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import {
  chmod,
  mkdir,
  mkdtemp,
  readFile,
  readlink,
  rm,
  stat,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import {
  applyInstallation,
  inspectInstallation,
  planInstallation,
} from "../src/install/installer.js";
import { checkFiles, writePlannedFile } from "../src/install/preconditions.js";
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

test(
  "setup keeps the existing personal instructions mode under a restrictive umask",
  {
    skip: process.platform === "win32",
  },
  async () => {
    const configRoot = await mkdtemp(path.join(tmpdir(), "bionic-mode-"));
    const file = path.join(configRoot, "AGENTS.md");
    await writeFile(file, "Existing instructions\n");
    await chmod(file, 0o640);

    const target: Target = {
      agent: "codex",
      version: "0.172.0",
      configRoot,
      scope: "user",
      evidence: ["explicit"],
    };

    const verify = async (workflow: "setup" | "uninstall", expected: string) => {
      const prepared = await planInstallation({ workflow, target });
      const result = await applyInstallation(prepared);
      const info = await stat(file);
      assert.equal(result.status, expected);
      assert.equal(info.mode % 0o1000, 0o640);
    };

    const mask = process.umask(0o077);

    try {
      await verify("setup", "configured");
      await verify("uninstall", "removed");
    } finally {
      process.umask(mask);
    }

    assert.equal(await readFile(file, "utf-8"), "Existing instructions\n");
  },
);

test("a later edit survives even after the installer has checked the whole plan", async () => {
  const configRoot = await mkdtemp(path.join(tmpdir(), "bionic-later-edit-"));

  const target: Target = {
    agent: "codex",
    version: "0.172.0",
    configRoot,
    scope: "user",
    evidence: ["explicit"],
  };

  const prepared = await planInstallation({ workflow: "setup", target });

  const operation = prepared.execution.find(
    (item) => item.kind === "write-file" && item.path.endsWith("AGENTS.md"),
  );

  assert.ok(operation && operation.kind === "write-file");
  assert.equal(await checkFiles(prepared), undefined);
  await writeFile(operation.path, "new personal instructions");
  await assert.rejects(writePlannedFile(operation, prepared), /changed after planning/u);
  assert.equal(prepared.publicPlan.conflicts[0]?.code, "stale-plan");
  assert.equal(await readFile(operation.path, "utf-8"), "new personal instructions");
});

for (const [scenario, before, remains] of [
  ["new tree", "", ""],
  ["existing shared parent", "stark-ai", "stark-ai"],
  [
    "existing installations",
    "stark-ai/bionic-reading/installations",
    "stark-ai/bionic-reading/installations",
  ],
  ["later sibling", "", "stark-ai/bionic-reading/installations"],
] as const) {
  test(`uninstall preserves the correct directories for ${scenario}`, async () => {
    const configRoot = await mkdtemp(path.join(tmpdir(), "bionic-state-directories-"));
    await mkdir(path.join(configRoot, before), { recursive: true });

    const target: Target = {
      agent: "codex",
      version: "0.172.0",
      configRoot,
      scope: "user",
      evidence: ["explicit"],
    };

    const run = async (workflow: "setup" | "uninstall") =>
      applyInstallation(await planInstallation({ workflow, target }));

    const setup = await run("setup");
    assert.equal(setup.status, "configured");
    const sibling = path.join(configRoot, "stark-ai/bionic-reading/installations/personal-note");

    if (scenario === "later sibling") {
      await writeFile(sibling, "retain");
    }

    const removal = await run("uninstall");
    assert.equal(removal.status, "removed");

    for (const relative of [
      "",
      "stark-ai",
      "stark-ai/bionic-reading",
      "stark-ai/bionic-reading/installations",
    ]) {
      assert.equal(existsSync(path.join(configRoot, relative)), remains.startsWith(relative));
    }

    if (scenario === "later sibling") {
      assert.equal(await readFile(sibling, "utf-8"), "retain");
    }
  });
}

test(
  "apply preserves read-only personal instructions before writing a recovery record",
  { skip: process.platform === "win32" },
  async () => {
    const configRoot = await mkdtemp(path.join(tmpdir(), "bionic-read-only-"));
    const file = path.join(configRoot, "AGENTS.md");
    await writeFile(file, "Personal instructions");
    await chmod(file, 0o444);

    const target: Target = {
      agent: "codex",
      version: "0.172.0",
      configRoot,
      scope: "user",
      evidence: ["explicit"],
    };

    const prepared = await planInstallation({ workflow: "setup", target });
    assert.equal(prepared.publicPlan.conflicts[0]?.code, "read-only-target");
    const result = await applyInstallation(prepared);
    assert.equal(result.status, "conflict");
    assert.equal(result.conflicts[0]?.code, "read-only-target");
    assert.deepEqual(result.changedPaths, []);
    assert.equal(await readFile(file, "utf-8"), "Personal instructions");
    assert.equal(existsSync(path.join(configRoot, "stark-ai")), false);
  },
);

test("setup and removal preserve a personal instructions symlink and edit its target", async () => {
  const configRoot = await mkdtemp(path.join(tmpdir(), "bionic-linked-config-"));
  const file = path.join(configRoot, "personal.md");
  const link = path.join(configRoot, "AGENTS.md");
  await writeFile(file, "Personal instructions\r\n");
  await symlink("personal.md", link, "file");

  const target: Target = {
    agent: "codex",
    version: "0.172.0",
    configRoot,
    scope: "user",
    evidence: ["explicit"],
  };

  const run = async (workflow: "setup" | "uninstall") =>
    applyInstallation(await planInstallation({ workflow, target }));

  const installed = await run("setup");
  assert.equal(installed.status, "configured");
  assert.equal(await readlink(link), "personal.md");
  assert.match(await readFile(file, "utf-8"), /stark-ai:bionic-reading:start/u);
  const removed = await run("uninstall");
  assert.equal(removed.status, "removed");
  assert.equal(await readlink(link), "personal.md");
  assert.equal(await readFile(file, "utf-8"), "Personal instructions\r\n");
});
