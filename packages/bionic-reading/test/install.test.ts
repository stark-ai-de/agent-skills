import assert from "node:assert/strict";
import { access, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import {
  applyInstallation,
  inspectInstallation,
  planInstallation,
} from "../src/install/installer.js";
import { journalPath, lockPath, statePath } from "../src/install/state-paths.js";
import type { Target } from "../src/install/target-types.js";

async function target(): Promise<Target> {
  const configRoot = await mkdtemp(path.join(tmpdir(), "bionic-install-"));

  return { agent: "codex", version: "1.0.0", configRoot, scope: "user", evidence: ["explicit"] };
}

test("planning is read-only and apply reports every changed path", async () => {
  const selected = await target();
  const prepared = await planInstallation({ workflow: "setup", target: selected });
  await assert.rejects(readFile(path.join(selected.configRoot, "AGENTS.md")));
  const receipt = await applyInstallation(prepared);
  assert.equal(receipt.status, "configured");
  assert.ok(receipt.changedPaths.includes(path.join(selected.configRoot, "AGENTS.md")));
  assert.ok(
    receipt.changedPaths.some((entry) =>
      entry.includes(path.join("stark-ai", "bionic-reading", "installations")),
    ),
  );
});

test("apply rejects a stale plan without overwriting an external edit", async () => {
  const selected = await target();
  const file = path.join(selected.configRoot, "AGENTS.md");
  await writeFile(file, "first\n");
  const prepared = await planInstallation({ workflow: "setup", target: selected });
  await writeFile(file, "external\n");
  const receipt = await applyInstallation(prepared);
  assert.equal(receipt.status, "conflict");
  assert.equal(await readFile(file, "utf-8"), "external\n");
});

test("identical setup is a no-op", async () => {
  const selected = await target();
  await applyInstallation(await planInstallation({ workflow: "setup", target: selected }));

  const receipt = await applyInstallation(
    await planInstallation({ workflow: "setup", target: selected }),
  );

  assert.equal(receipt.status, "unchanged");
  assert.deepEqual(receipt.changedPaths, []);
});

test("doctor and planning do not create an absent config root", async () => {
  const parent = await mkdtemp(path.join(tmpdir(), "bionic-readonly-"));
  const configRoot = path.join(parent, "missing", "profile");

  const selected: Target = {
    agent: "codex",
    version: null,
    configRoot,
    scope: "user",
    evidence: ["explicit"],
  };

  await inspectInstallation(selected);
  await planInstallation({ workflow: "setup", target: { ...selected, version: "1.0.0" } });
  await assert.rejects(access(configRoot));
});

test("setup falls back to manual when the host version cannot be established", async () => {
  const selected = await target();

  const prepared = await planInstallation({
    workflow: "setup",
    target: { ...selected, version: null },
  });

  const receipt = await applyInstallation(prepared);
  assert.equal(receipt.status, "manual-required");
  assert.equal(receipt.strategy, "manual");
  assert.deepEqual(receipt.changedPaths, []);
});

test("unknown state schema blocks setup and remains visible to doctor", async () => {
  const selected = await target();
  await mkdir(path.dirname(statePath(selected)), { recursive: true });
  await writeFile(statePath(selected), '{"schemaVersion":99}\n');
  const planned = await planInstallation({ workflow: "setup", target: selected });
  assert.equal(planned.publicPlan.conflicts[0]?.code, "unsupported-state-schema");
  const doctor = await inspectInstallation(selected);
  assert.equal(doctor.operation, "doctor");
  assert.equal(doctor.status, "conflict");
  assert.equal(doctor.conflicts[0]?.code, "unsupported-state-schema");
});

test("update preserves recorded options when flags are omitted", async () => {
  const selected = await target();
  await applyInstallation(
    await planInstallation({
      workflow: "setup",
      target: selected,
      optionOverrides: { prefixRatio: 0.7, minWordLength: 5 },
    }),
  );
  const update = await planInstallation({ workflow: "update", target: selected });
  assert.deepEqual(update.publicPlan.effectiveOptions, { prefixRatio: 0.7, minWordLength: 5 });
});

test("public previews never expose unrelated configuration bytes", async () => {
  const selected = await target();
  await writeFile(path.join(selected.configRoot, "AGENTS.md"), "PRIVATE_TOKEN=never-show\n");
  const planned = await planInstallation({ workflow: "setup", target: selected });
  assert.doesNotMatch(JSON.stringify(planned.publicPlan), /PRIVATE_TOKEN|never-show/);
  assert.match(planned.publicPlan.changes[0]?.preview ?? "", /stark-ai:bionic-reading/);
});

test("pending journal and cross-process lock block mutation", async () => {
  const selected = await target();
  const prepared = await planInstallation({ workflow: "setup", target: selected });
  const normalized = prepared.publicPlan.target;
  await mkdir(path.dirname(journalPath(normalized)), { recursive: true });
  await writeFile(journalPath(normalized), '{"schemaVersion":1}\n');
  assert.equal((await applyInstallation(prepared)).conflicts[0]?.code, "recovery-required");
  await rm(journalPath(normalized));
  const lockedPlan = await planInstallation({ workflow: "setup", target: selected });
  await mkdir(lockPath(normalized), { recursive: true });
  assert.equal((await applyInstallation(lockedPlan)).conflicts[0]?.code, "lock-conflict");
});

test("symlink escaping the selected profile is rejected", async () => {
  const selected = await target();
  const outside = await mkdtemp(path.join(tmpdir(), "bionic-outside-"));
  await symlink(
    path.join(outside, "AGENTS.md"),
    path.join(selected.configRoot, "AGENTS.md"),
    "file",
  );
  const prepared = await planInstallation({ workflow: "setup", target: selected });
  assert.equal((await applyInstallation(prepared)).conflicts[0]?.code, "path-outside-profile");
});

test("Codex uninstall preserves a user-edited managed block", async () => {
  const selected = await target();
  await applyInstallation(await planInstallation({ workflow: "setup", target: selected }));
  const file = path.join(selected.configRoot, "AGENTS.md");
  await writeFile(file, (await readFile(file, "utf-8")).replace("best-effort", "user-edited"));
  const uninstall = await planInstallation({ workflow: "uninstall", target: selected });
  assert.equal(uninstall.publicPlan.conflicts[0]?.code, "owned-content-drift");
  assert.match(await readFile(file, "utf-8"), /user-edited/);
});

test("OpenCode uninstall removes only its array entry and preserves later entries", async () => {
  const configRoot = await mkdtemp(path.join(tmpdir(), "bionic-opencode-"));

  const selected: Target = {
    agent: "opencode",
    version: "1.0.0",
    configRoot,
    scope: "user",
    evidence: ["explicit"],
  };

  await writeFile(
    path.join(configRoot, "opencode.jsonc"),
    '{\n  // keep\n  "instructions": ["original.md"]\n}\n',
  );
  await applyInstallation(await planInstallation({ workflow: "setup", target: selected }));
  const config = path.join(configRoot, "opencode.jsonc");
  await writeFile(config, (await readFile(config, "utf-8")).replace("]", ', "later.md"]'));

  const receipt = await applyInstallation(
    await planInstallation({ workflow: "uninstall", target: selected }),
  );

  assert.equal(receipt.status, "removed");
  assert.match(await readFile(config, "utf-8"), /original\.md/);
  assert.match(await readFile(config, "utf-8"), /later\.md/);
  assert.doesNotMatch(await readFile(config, "utf-8"), /stark-bionic-reading/);
});

test("Claude uninstall restores the prior scalar while preserving unrelated settings", async () => {
  const configRoot = await mkdtemp(path.join(tmpdir(), "bionic-claude-"));

  const selected: Target = {
    agent: "claude-code",
    version: "1.0.0",
    configRoot,
    scope: "user",
    evidence: ["explicit"],
  };

  await writeFile(path.join(configRoot, "settings.json"), '{"other":true}\n');
  await applyInstallation(await planInstallation({ workflow: "setup", target: selected }));

  const receipt = await applyInstallation(
    await planInstallation({ workflow: "uninstall", target: selected }),
  );

  assert.equal(receipt.status, "removed");
  assert.deepEqual(JSON.parse(await readFile(path.join(configRoot, "settings.json"), "utf-8")), {
    other: true,
  });
});

test("Claude uninstall preserves unrelated settings added after setup", async () => {
  const configRoot = await mkdtemp(path.join(tmpdir(), "bionic-claude-later-"));

  const selected: Target = {
    agent: "claude-code",
    version: "1.0.0",
    configRoot,
    scope: "user",
    evidence: ["explicit"],
  };

  await writeFile(path.join(configRoot, "settings.json"), '{"outputStyle":"default"}\n');
  await applyInstallation(await planInstallation({ workflow: "setup", target: selected }));
  const settingsPath = path.join(configRoot, "settings.json");
  await writeFile(
    settingsPath,
    (await readFile(settingsPath, "utf-8")).replace("}", ',\n  "later": true\n}'),
  );

  const receipt = await applyInstallation(
    await planInstallation({ workflow: "uninstall", target: selected }),
  );

  assert.equal(receipt.status, "removed");
  assert.deepEqual(JSON.parse(await readFile(settingsPath, "utf-8")), {
    outputStyle: "default",
    later: true,
  });
});
