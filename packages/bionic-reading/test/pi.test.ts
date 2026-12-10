import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import {
  access,
  chmod,
  mkdtemp,
  readFile,
  readlink,
  rename,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { planInstallation } from "./fixtures/qualified-planner.js";

import { applyInstallation } from "../src/install/apply.js";
import { inspectInstallation } from "../src/install/installer.js";
import { journalPath, statePath } from "../src/install/state-paths.js";
import type { Target } from "../src/install/target-types.js";
import { readState, RUNTIME_VERSION } from "../src/install/state.js";
import { planPi } from "../src/hosts/pi.js";
import register, { PI_MAX_SYNCHRONOUS_MARKDOWN_BYTES } from "../src/pi.js";

test("Pi install uses an exact native npm source without project scope", async () => {
  const configRoot = await mkdtemp(path.join(tmpdir(), "bionic-pi-plan-"));

  const prepared = await planPi({
    workflow: "setup",
    target: { agent: "pi", version: "1.7.0", configRoot, scope: "user", evidence: ["explicit"] },
  });

  const operation = prepared.execution.find((item) => item.kind === "process");
  assert.ok(operation && operation.kind === "process");
  assert.deepEqual(operation.args, [
    "install",
    `npm:@stark-ai-de/bionic-reading@${RUNTIME_VERSION}`,
  ]);
  assert.ok(!operation.args.includes("--local"));
});

test("Pi refuses to replace preexisting personal options without ownership", async () => {
  const configRoot = await mkdtemp(path.join(tmpdir(), "bionic-existing-pi-"));
  const options = path.join(configRoot, "bionic-reading.json");
  await writeFile(options, '{"enabled":false}');

  const plan = await planPi({
    workflow: "setup",
    target: { agent: "pi", version: "1.7.0", configRoot, scope: "user", evidence: ["explicit"] },
  });

  assert.equal(plan.publicPlan.conflicts[0]?.code, "owned-content-drift");
  assert.deepEqual(plan.execution, []);
  assert.equal(await readFile(options, "utf-8"), '{"enabled":false}');
});

const registered = (directory = mkdtempSync(path.join(tmpdir(), "bionic-pi-render-"))) => {
  type Transformer = (
    markdown: string,
    context: { messageType: string; isStreaming: boolean },
  ) => string;

  interface Command {
    handler: (args: string, context: { ui: typeof ui }) => Promise<void>;
  }

  const notices: { message: string; type: string }[] = [];
  const ui = { notify: (message: string, type: string) => notices.push({ message, type }) };
  const events = new Map<string, () => void>();
  let transformer: Transformer | undefined;
  let command: Command | undefined;
  let options: { messageTypes?: string[] } | undefined;
  const previous = process.env.PI_CODING_AGENT_DIR;
  process.env.PI_CODING_AGENT_DIR = directory;

  try {
    register({
      on(name, listener) {
        events.set(name, () => listener({ type: name, reason: "startup" }, { ui, hasUI: true }));

        return () => events.delete(name);
      },
      registerMarkdownTransformer(render, filter) {
        transformer = render;
        options = filter;
      },
      registerCommand(name, entry) {
        if (name === "bionic") {
          command = entry;
        }
      },
    });
  } finally {
    if (previous === undefined) {
      delete process.env.PI_CODING_AGENT_DIR;
    } else {
      process.env.PI_CODING_AGENT_DIR = previous;
    }
  }

  assert.ok(transformer);
  assert.ok(command);

  const runCommand = (args: string) => command.handler(args, { ui });

  return {
    transformer,
    runCommand,
    options,
    notices,
    start: () => events.get("session_start")?.(),
  };
};

test("Pi registers an assistant-only transformer with a defensive check", () => {
  const { transformer, options } = registered();
  assert.deepEqual(options, { messageTypes: ["assistant"] });
  assert.equal(
    transformer("ordinary words", { messageType: "user", isStreaming: false }),
    "ordinary words",
  );
  assert.notEqual(
    transformer("ordinary words", { messageType: "assistant", isStreaming: false }),
    "ordinary words",
  );
});

test("Pi session controls toggle without persistence", async () => {
  const { transformer, runCommand } = registered();
  await runCommand("off");
  assert.equal(
    transformer("ordinary words", { messageType: "assistant", isStreaming: false }),
    "ordinary words",
  );
  await runCommand("on");
  assert.notEqual(
    transformer("ordinary words", { messageType: "assistant", isStreaming: false }),
    "ordinary words",
  );
});

test("Pi applies its measured synchronous cutoff without changing the core limit", () => {
  const { transformer } = registered();
  const exact = "Reading ".repeat(Math.floor(PI_MAX_SYNCHRONOUS_MARKDOWN_BYTES / 8));
  assert.equal(Buffer.byteLength(exact, "utf-8"), PI_MAX_SYNCHRONOUS_MARKDOWN_BYTES);
  assert.notEqual(transformer(exact, { messageType: "assistant", isStreaming: false }), exact);
  const over = `${exact}x`;
  assert.equal(transformer(over, { messageType: "assistant", isStreaming: false }), over);
  assert.equal(transformer(over, { messageType: "assistant", isStreaming: true }), over);
});

test("Pi session on overrides a disabled saved preference without changing its file", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "bionic-pi-disabled-"));
  const file = path.join(directory, "bionic-reading.json");
  const saved = JSON.stringify({ enabled: false, prefixRatio: 0.25, minWordLength: 4 });
  await writeFile(file, saved);

  const { transformer, runCommand } = registered(directory);
  const context = { messageType: "assistant", isStreaming: false };
  assert.equal(transformer("Reading", context), "Reading");
  await runCommand("on");
  assert.equal(transformer("Reading", context), "**Re**ading");
  assert.equal(await readFile(file, "utf-8"), saved);
});

for (const saved of ["{", "null", "false", "42", '"text"', "[]", '{"enabled":"yes"}']) {
  test(`invalid Pi options ${saved} disable rendering until a valid reload`, async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "bionic-pi-invalid-"));
    const file = path.join(directory, "bionic-reading.json");
    await writeFile(file, saved);
    const { transformer, runCommand, start, notices } = registered(directory);
    start();
    start();
    const context = { messageType: "assistant", isStreaming: false };
    assert.equal(transformer("Reading", context), "Reading");
    await runCommand("on");
    assert.equal(transformer("Reading", context), "Reading");
    const warnings = notices.filter((notice) => notice.type === "warning");
    assert.equal(warnings.length, 1);
    assert.ok(warnings[0]?.message.includes(file));
    assert.match(warnings[0]?.message ?? "", /reload/u);
    assert.match(notices.at(-1)?.message ?? "", /off/u);
    assert.equal(await readFile(file, "utf-8"), saved);
  });
}

const installedPiFixture = async (legacy = false) => {
  const configRoot = await mkdtemp(path.join(tmpdir(), "bionic-pi-install-"));

  const selected: Target = {
    agent: "pi",
    configRoot,
    version: "1.7.0",
    scope: "user",
    evidence: ["explicit"],
  };

  const draft = await planInstallation({ workflow: "setup", target: selected });
  const native = draft.execution.find((operation) => operation.kind === "process");
  assert.ok(native);
  const pin = legacy ? `npm:@stark-ai/bionic-reading@${RUNTIME_VERSION}` : native.afterSource;
  const dir = draft.publicPlan.target.configRoot;
  const config = path.join(dir, "settings.json");
  const sibling = "npm:unrelated@1.2.3";
  draft.execution.splice(draft.execution.indexOf(native), 1);
  await applyInstallation(draft);

  if (legacy) {
    const state = await readState(draft.publicPlan.target);
    assert.ok(state);
    const owned = state.effects.find((effect) => effect.kind === "pi-package");
    assert.ok(owned);
    owned.path = `npm:@stark-ai/bionic-reading@${RUNTIME_VERSION}`;
    await writeFile(statePath(draft.publicPlan.target), JSON.stringify(state));
  }

  await writeFile(config, JSON.stringify({ packages: [sibling, pin] }));

  return { selected, dir, config, sibling, normalized: draft.publicPlan.target };
};

for (const workflow of ["setup", "update"] as const) {
  test(`Pi ${workflow} refuses a scope migration before changing the profile`, async (t) => {
    const { selected, dir, config, normalized } = await installedPiFixture(true);
    t.after(() => rm(dir, { recursive: true, force: true }));
    const files = [config, path.join(dir, "bionic-reading.json"), statePath(normalized)];
    const before = await Promise.all(files.map((file) => readFile(file)));

    const plan = await planInstallation({
      workflow,
      target: selected,
      optionOverrides: { prefixRatio: 0.8 },
    });

    assert.equal(plan.publicPlan.conflicts[0]?.code, "package-declaration-conflict");
    assert.match(plan.publicPlan.conflicts[0]?.message ?? "", /uninstall.*setup/iu);
    assert.deepEqual(plan.execution, []);
    assert.deepEqual(plan.publicPlan.changes, []);

    const result = await applyInstallation(plan);
    assert.equal(result.status, "conflict");
    assert.deepEqual(result.changedPaths, []);
    assert.deepEqual(await Promise.all(files.map((file) => readFile(file))), before);
    await assert.rejects(access(journalPath(normalized)), { code: "ENOENT" });
  });
}

test("Pi uninstall still removes an owned package under the former scope", async (t) => {
  const { selected, dir, config, sibling, normalized } = await installedPiFixture(true);
  t.after(() => rm(dir, { recursive: true, force: true }));
  const plan = await planInstallation({ workflow: "uninstall", target: selected });
  assert.deepEqual(plan.publicPlan.conflicts, []);
  const native = plan.execution.find((operation) => operation.kind === "process");
  assert.ok(native);
  assert.deepEqual(native.args, ["remove", `npm:@stark-ai/bionic-reading@${RUNTIME_VERSION}`]);

  native.executable = process.execPath;
  native.args = [
    "-e",
    `require("node:fs").writeFileSync("settings.json", JSON.stringify({ packages: [${JSON.stringify(sibling)}] }));`,
  ];

  const result = await applyInstallation(plan);
  assert.equal(result.status, "removed");
  assert.deepEqual(JSON.parse(await readFile(config, "utf-8")).packages, [sibling]);
  await assert.rejects(access(path.join(dir, "bionic-reading.json")), { code: "ENOENT" });
  await assert.rejects(access(statePath(normalized)), { code: "ENOENT" });
});

for (const drift of ["missing options", "changed declaration", "missing declaration"] as const) {
  test(`Pi doctor reports ${drift} without changing the profile`, async () => {
    const { selected, dir, config, sibling } = await installedPiFixture();
    const options = path.join(dir, "bionic-reading.json");

    if (drift === "missing options") {
      await rm(options);
    } else {
      const packages =
        drift === "changed declaration"
          ? [sibling, "npm:@stark-ai-de/bionic-reading@0.0.9"]
          : [sibling];

      await writeFile(config, JSON.stringify({ packages }));
    }

    const bytes = await readFile(config);
    const result = await inspectInstallation(selected);
    assert.equal(result.status, "conflict");
    assert.equal(result.verification.artifact, "fail");
    assert.equal(result.conflicts[0]?.target, drift === "missing options" ? options : config);
    assert.deepEqual(result.changedPaths, []);
    assert.deepEqual(await readFile(config), bytes);

    if (drift === "missing options") {
      await assert.rejects(access(options), { code: "ENOENT" });
    }
  });
}

for (const exit of [0, 1]) {
  test(`Pi receipts include native settings edits when removal exits ${exit}`, async () => {
    const { selected, config, sibling } = await installedPiFixture();
    const destination = `${config}.personal`;
    await rename(config, destination);
    await symlink(path.basename(destination), config, "file");
    const remove = await planInstallation({ workflow: "uninstall", target: selected });
    const native = remove.execution.find((item) => item.kind === "process");
    assert.ok(native);
    native.executable = process.execPath;
    native.args = [
      "-e",
      `require("node:fs").writeFileSync("settings.json", JSON.stringify({ packages: [${JSON.stringify(sibling)}] })); process.exitCode = ${exit}`,
    ];
    const result = await applyInstallation(remove);
    assert.equal(result.status, exit === 0 ? "removed" : "partial");
    assert.ok(result.changedPaths.includes(destination));
    assert.equal(await readlink(config), path.basename(destination));

    if (exit !== 0) {
      assert.ok(result.nextActions.some((action) => action.includes("journal")));
    }

    assert.deepEqual(JSON.parse(await readFile(config, "utf-8")).packages, [sibling]);
  });
}

test("missing Pi retains only its package and supports later native cleanup", async () => {
  const { selected, dir, config, sibling, normalized } = await installedPiFixture();
  const uninstall = await planInstallation({ workflow: "uninstall", target: selected });
  const removal = uninstall.execution.find((operation) => operation.kind === "process");
  assert.ok(removal);
  removal.executable = path.join(dir, "absent-pi");
  const result = await applyInstallation(uninstall);
  assert.equal(result.status, "partial");
  assert.ok(!result.changedPaths.includes(config));
  assert.ok(
    result.nextActions[0]?.includes(`pi remove npm:@stark-ai-de/bionic-reading@${RUNTIME_VERSION}`),
  );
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

test(
  "Pi setup preflights read-only native settings before creating options",
  { skip: process.platform === "win32" },
  async () => {
    const configRoot = await mkdtemp(path.join(tmpdir(), "bionic-pi-read-only-"));

    const selected: Target = {
      agent: "pi",
      configRoot,
      version: "1.7.0",
      scope: "user",
      evidence: ["explicit"],
    };

    const config = path.join(configRoot, "settings.json");
    await writeFile(config, "{}", { mode: 0o444 });

    try {
      const plan = await planInstallation({ workflow: "setup", target: selected });
      const result = await applyInstallation(plan);
      assert.equal(result.conflicts[0]?.code, "read-only-target");
      assert.equal(result.conflicts[0]?.target, config);
      assert.deepEqual(result.changedPaths, []);
      await assert.rejects(access(path.join(configRoot, "bionic-reading.json")), {
        code: "ENOENT",
      });
    } finally {
      await chmod(config, 0o600);
    }
  },
);
