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

const target = async (): Promise<Target> => {
  const configRoot = await mkdtemp(path.join(tmpdir(), "bionic-install-"));

  return { agent: "codex", version: "0.172.0", configRoot, scope: "user", evidence: ["explicit"] };
};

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
  await planInstallation({ workflow: "setup", target: { ...selected, version: "0.172.0" } });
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

test("a later Codex override shadows the personal block without acquiring the override", async () => {
  const selected = await target();
  await applyInstallation(await planInstallation({ workflow: "setup", target: selected }));
  const override = path.join(selected.configRoot, "AGENTS.override.md");
  await writeFile(override, "User instructions");

  const update = await applyInstallation(
    await planInstallation({ workflow: "update", target: selected }),
  );

  assert.equal(update.status, "conflict");
  assert.equal(update.verification.effectiveConfig, "shadowed");
  const doctor = await inspectInstallation(selected);
  assert.equal(doctor.verification.effectiveConfig, "shadowed");

  const removal = await applyInstallation(
    await planInstallation({ workflow: "uninstall", target: selected }),
  );

  assert.equal(removal.status, "removed");
  assert.equal(await readFile(override, "utf-8"), "User instructions");
});

test("an unqualified prompt host version produces a manual plan without writing files", async () => {
  const selected = await target();

  const prepared = await planInstallation({
    workflow: "setup",
    target: { ...selected, version: "999.0.0" },
  });

  const receipt = await applyInstallation(prepared);
  assert.equal(receipt.status, "manual-required");
  assert.deepEqual(receipt.changedPaths, []);
  await assert.rejects(access(path.join(selected.configRoot, "AGENTS.md")));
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

test("doctor and uninstall reject malformed nested ownership without touching its path", async () => {
  const selected = await target();
  const outside = path.join(path.dirname(selected.configRoot), "unrelated.txt");

  const malformed = {
    schemaVersion: 1,
    installerVersion: "0.1.0",
    target: selected,
    strategy: "prompt",
    options: { prefixRatio: 0.5, minWordLength: 3 },
    status: "installed",
    effects: [
      {
        kind: "whole-file",
        path: outside,
        beforeDigest: null,
        afterDigest: "not-a-digest",
      },
    ],
  };

  await writeFile(outside, "keep\n");
  await mkdir(path.dirname(statePath(selected)), { recursive: true });
  await writeFile(statePath(selected), `${JSON.stringify(malformed)}\n`);

  const doctor = await inspectInstallation(selected);
  assert.equal(doctor.conflicts[0]?.code, "corrupt-state");

  const uninstall = await applyInstallation(
    await planInstallation({ workflow: "uninstall", target: selected }),
  );

  assert.equal(uninstall.status, "conflict");
  assert.equal(uninstall.conflicts[0]?.code, "corrupt-state");
  assert.equal(await readFile(outside, "utf-8"), "keep\n");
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
  assert.doesNotMatch(JSON.stringify(planned.publicPlan), /PRIVATE_TOKEN|never-show/u);
  assert.match(planned.publicPlan.changes[0]?.preview ?? "", /stark-ai:bionic-reading/u);
});

test("pending journal and cross-process lock block mutation", async () => {
  const selected = await target();
  const prepared = await planInstallation({ workflow: "setup", target: selected });
  const normalized = prepared.publicPlan.target;
  await mkdir(path.dirname(journalPath(normalized)), { recursive: true });
  await writeFile(journalPath(normalized), '{"schemaVersion":1}\n');
  const preparedReceipt = await applyInstallation(prepared);
  assert.equal(preparedReceipt.conflicts[0]?.code, "recovery-required");
  await rm(journalPath(normalized));
  const lockedPlan = await planInstallation({ workflow: "setup", target: selected });
  await mkdir(lockPath(normalized), { recursive: true });
  const lockedPlanReceipt = await applyInstallation(lockedPlan);
  assert.equal(lockedPlanReceipt.conflicts[0]?.code, "lock-conflict");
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
  const preparedReceipt = await applyInstallation(prepared);
  assert.equal(preparedReceipt.conflicts[0]?.code, "path-outside-profile");
});

test("Codex uninstall preserves a user-edited managed block", async () => {
  const selected = await target();
  await applyInstallation(await planInstallation({ workflow: "setup", target: selected }));
  const file = path.join(selected.configRoot, "AGENTS.md");
  const previous = await readFile(file, "utf-8");
  await writeFile(file, previous.replace("best-effort", "user-edited"));
  const uninstall = await planInstallation({ workflow: "uninstall", target: selected });
  assert.equal(uninstall.publicPlan.conflicts[0]?.code, "owned-content-drift");
  assert.match(await readFile(file, "utf-8"), /user-edited/u);
});

test("OpenCode uninstall removes only its array entry and preserves later entries", async () => {
  const configRoot = await mkdtemp(path.join(tmpdir(), "bionic-opencode-"));

  const selected: Target = {
    agent: "opencode",
    version: "2.4.2",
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
  const previous = await readFile(config, "utf-8");
  await writeFile(config, previous.replace("]", ', "later.md"]'));

  const receipt = await applyInstallation(
    await planInstallation({ workflow: "uninstall", target: selected }),
  );

  assert.equal(receipt.status, "removed");
  assert.match(await readFile(config, "utf-8"), /original\.md/u);
  assert.match(await readFile(config, "utf-8"), /later\.md/u);
  assert.doesNotMatch(await readFile(config, "utf-8"), /stark-bionic-reading/u);
});

test("Claude uninstall restores the prior scalar while preserving unrelated settings", async () => {
  const configRoot = await mkdtemp(path.join(tmpdir(), "bionic-claude-"));

  const selected: Target = {
    agent: "claude-code",
    version: "2.1.334",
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
    version: "2.1.334",
    configRoot,
    scope: "user",
    evidence: ["explicit"],
  };

  await writeFile(path.join(configRoot, "settings.json"), '{"outputStyle":"default"}\n');
  await applyInstallation(await planInstallation({ workflow: "setup", target: selected }));
  const settingsPath = path.join(configRoot, "settings.json");
  const previous = await readFile(settingsPath, "utf-8");
  await writeFile(settingsPath, previous.replace("}", ',\n  "later": true\n}'));

  const receipt = await applyInstallation(
    await planInstallation({ workflow: "uninstall", target: selected }),
  );

  assert.equal(receipt.status, "removed");
  assert.deepEqual(JSON.parse(await readFile(settingsPath, "utf-8")), {
    outputStyle: "default",
    later: true,
  });
});

test("doctor reports a missing block and shows the recorded installer version", async () => {
  const selected = await target();
  await applyInstallation(await planInstallation({ workflow: "setup", target: selected }));
  const file = path.join(selected.configRoot, "AGENTS.md");
  await writeFile(file, "personal instructions");
  const record = statePath(selected);
  const original = await readFile(record, "utf-8");
  const bytes = original.replace('"installerVersion": "0.1.0"', '"installerVersion": "0.0.9"');
  await writeFile(record, bytes);

  const diagnosis = await inspectInstallation(selected);
  assert.equal(diagnosis.installationVersion, "0.0.9");
  assert.equal(diagnosis.conflicts[0]?.code, "owned-content-drift");
  assert.deepEqual(diagnosis.changedPaths, []);
  assert.equal(await readFile(record, "utf-8"), bytes);
});

const startMarker = "<!-- stark-ai:bionic-reading:start schema=1 -->";
const endMarker = "<!-- stark-ai:bionic-reading:end -->";

for (const [source, code] of [
  [`${startMarker}personal${endMarker}`, "owned-content-drift"],
  [`${endMarker}${startMarker}`, "malformed-markers"],
] as const) {
  test(`setup preserves existing instructions on ${code}`, async () => {
    const selected = await target();
    const file = path.join(selected.configRoot, "AGENTS.md");
    await writeFile(file, source);

    const result = await applyInstallation(
      await planInstallation({ workflow: "setup", target: selected }),
    );

    assert.equal(result.conflicts[0]?.code, code);
    assert.equal(result.installationVersion, null);
    assert.equal(await readFile(file, "utf-8"), source);
    assert.deepEqual(result.changedPaths, []);
  });
}

test("upgrading unchanged instructions updates only the version record", async () => {
  const selected = await target();
  await applyInstallation(await planInstallation({ workflow: "setup", target: selected }));
  const record = statePath(selected);
  const original = await readFile(record, "utf-8");
  await writeFile(
    record,
    original.replace('"installerVersion": "0.1.0"', '"installerVersion": "0.0.9"'),
  );
  const plan = await planInstallation({ workflow: "update", target: selected });
  assert.equal(plan.recordedVersion, "0.0.9");
  const result = await applyInstallation(plan);
  assert.deepEqual(result.changedPaths, [record]);
  assert.equal(result.installationVersion, "0.1.0");
});

for (const original of ["", " \t\r\n", "Keep this", "\uFEFFKeep this\r\n"]) {
  test(`Codex uninstall restores original bytes for ${JSON.stringify(original)}`, async () => {
    const selected = await target();
    const file = path.join(selected.configRoot, "AGENTS.md");
    await writeFile(file, original);
    await applyInstallation(await planInstallation({ workflow: "setup", target: selected }));
    await applyInstallation(
      await planInstallation({
        workflow: "update",
        target: selected,
        optionOverrides: { prefixRatio: 0.7 },
      }),
    );

    const result = await applyInstallation(
      await planInstallation({ workflow: "uninstall", target: selected }),
    );

    assert.equal(result.status, "removed");
    assert.deepEqual(await readFile(file), Buffer.from(original));
  });
}

test("uninstall keeps later notes around the managed section", async () => {
  const selected = await target();
  const file = path.join(selected.configRoot, "AGENTS.md");
  await applyInstallation(await planInstallation({ workflow: "setup", target: selected }));
  const installed = await readFile(file, "utf-8");
  await writeFile(file, `Before\n${installed}\nAfter\n`);
  await applyInstallation(await planInstallation({ workflow: "uninstall", target: selected }));
  assert.equal(await readFile(file, "utf-8"), "Before\n\nAfter\n");
});

test("setup preserves instructions that cannot round-trip through UTF-8", async () => {
  const selected = await target();
  const file = path.join(selected.configRoot, "AGENTS.md");
  const original = Buffer.from([255, 254, 87, 0]);
  await writeFile(file, original);

  const result = await applyInstallation(
    await planInstallation({ workflow: "setup", target: selected }),
  );

  assert.equal(result.conflicts[0]?.code, "unsupported-encoding");
  assert.deepEqual(await readFile(file), original);
});

const installedPiFixture = async () => {
  const personal = await target();
  const selected: Target = { ...personal, agent: "pi", version: "1.7.0" };
  const draft = await planInstallation({ workflow: "setup", target: selected });
  const native = draft.execution.find((operation) => operation.kind === "process");
  assert.ok(native);
  const pin = native.afterSource;
  const dir = draft.publicPlan.target.configRoot;
  const config = path.join(dir, "settings.json");
  const sibling = "npm:unrelated@1.2.3";
  draft.execution.splice(draft.execution.indexOf(native), 1);
  await applyInstallation(draft);
  await writeFile(config, JSON.stringify({ packages: [sibling, pin] }));

  return { selected, dir, config, sibling, normalized: draft.publicPlan.target };
};

test("missing Pi retains only its package and supports later native cleanup", async () => {
  const { selected, dir, config, sibling, normalized } = await installedPiFixture();
  const uninstall = await planInstallation({ workflow: "uninstall", target: selected });
  const removal = uninstall.execution.find((operation) => operation.kind === "process");
  assert.ok(removal);
  removal.executable = path.join(dir, "absent-pi");
  const result = await applyInstallation(uninstall);
  assert.equal(result.status, "partial");
  assert.match(result.nextActions[0] ?? "", /pi remove npm:@stark-ai\/bionic-reading@0\.1\.0/u);
  await assert.rejects(access(path.join(dir, "bionic-reading.json")));
  await assert.rejects(access(journalPath(normalized)));
  const pending = await inspectInstallation(selected);
  assert.equal(pending.status, "partial");
  await writeFile(config, JSON.stringify({ packages: [sibling] }));
  const cleaned = await inspectInstallation(selected);
  assert.equal(cleaned.nextActions.length, 1);

  const finish = await applyInstallation(
    await planInstallation({ workflow: "uninstall", target: selected }),
  );

  assert.equal(finish.status, "removed");
  assert.deepEqual(JSON.parse(await readFile(config, "utf-8")).packages, [sibling]);
});

for (const workflow of ["setup", "update"] as const) {
  test(`${workflow} preserves profiles owned by a newer installer`, async () => {
    const selected = await target();
    const setup = await planInstallation({ workflow: "setup", target: selected });
    await applyInstallation(setup);
    const file = statePath(setup.publicPlan.target);
    const installed = await readFile(file, "utf-8");

    const newer = installed.replace(
      '"installerVersion": "0.1.0"',
      '"installerVersion": "0.10.0-beta.2"',
    );

    await writeFile(file, newer);

    const plan = await planInstallation({
      workflow,
      target: selected,
      optionOverrides: { prefixRatio: 0.7 },
    });

    assert.deepEqual(plan.execution, []);
    const result = await applyInstallation(plan);
    assert.equal(result.conflicts[0]?.code, "runtime-downgrade");
    assert.equal(result.installationVersion, "0.10.0-beta.2");
    assert.equal(await readFile(file, "utf-8"), newer);
  });
}
