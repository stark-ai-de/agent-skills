import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { access, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { applyInstallation } from "../src/install/apply.js";
import type { JsonValue } from "../src/install/json.js";
import { statePath } from "../src/install/state-paths.js";
import { readState } from "../src/install/state.js";
import type { Target } from "../src/install/target-types.js";
import { planInstallation } from "./fixtures/qualified-planner.js";

const run = (argv: string[], env = process.env) => {
  const entrypoint = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
  const result = spawnSync(process.execPath, [entrypoint, ...argv], { encoding: "utf-8", env });
  assert.ifError(result.error);

  return result;
};

const capture = (argv: string[]) => {
  const result = run(argv);

  return { code: result.status, value: JSON.parse(result.stdout) };
};

const runInput = (argv: string[], input: string) => {
  const entrypoint = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
  const result = spawnSync(process.execPath, [entrypoint, ...argv], { encoding: "utf-8", input });
  assert.ifError(result.error);

  return result;
};

const probeVersion = (root: string) =>
  run(["doctor", "--agent", "codex", "--config-root", path.join(root, "profile"), "--json"], {
    ...process.env,
    PATH: root,
  });

test("prompt JSON is one structured document", () => {
  const result = capture(["prompt", "--prefix-ratio", "0.6", "--min-word-length", "4", "--json"]);

  assert.equal(result.code, 0);
  assert.deepEqual(result.value.options, {
    prefixRatio: 0.6,
    minWordLength: 4,
  });
});

test("format renders stdin and file input without changing unrelated bytes", async () => {
  const stdin = runInput(["format"], "Reading helps");
  assert.equal(stdin.status, 0);
  assert.equal(stdin.stdout, "**Read**ing **hel**ps");

  const directory = await mkdtemp(path.join(tmpdir(), "bionic-format-"));

  try {
    const input = path.join(directory, "input.md");
    await writeFile(input, "Reading helps\n");
    const file = run(["format", input, "--prefix-ratio", "0.6"]);
    assert.equal(file.status, 0);
    assert.equal(file.stdout, "**Readi**ng **hel**ps\n");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("format JSON reports the transform receipt and conservative skips", () => {
  const input = "Reading helps";
  const output = "**Read**ing **hel**ps";
  const formatted = runInput(["format", "--json"], input);

  assert.equal(formatted.status, 0);
  assert.deepEqual(JSON.parse(formatted.stdout), {
    schemaVersion: 1,
    operation: "format",
    status: "formatted",
    options: { prefixRatio: 0.5, minWordLength: 3 },
    changed: true,
    inputBytes: Buffer.byteLength(input, "utf-8"),
    outputBytes: Buffer.byteLength(output, "utf-8"),
    markdown: output,
  });

  const unsafeInput = "Reading \\(x + y\\)";
  const skipped = runInput(["format", "--json"], unsafeInput);
  const receipt = JSON.parse(skipped.stdout);

  assert.equal(skipped.status, 0);
  assert.equal(receipt.status, "skipped");
  assert.equal(receipt.skippedReason, "unsafe-markdown");
  assert.equal(receipt.changed, false);
  assert.equal(receipt.markdown, unsafeInput);
});

test("format rejects missing files, extra positional arguments and workflow options", () => {
  const missing = capture(["format", "missing-file.md", "--json"]);
  assert.equal(missing.code, 2);
  assert.equal(missing.value.operation, "format");
  assert.equal(missing.value.status, "invalid-input");

  const extra = run(["format", "first.md", "second.md"]);
  assert.equal(extra.status, 2);
  assert.match(extra.stdout, /Unexpected positional argument/u);

  const workflowOption = capture(["format", "--agent", "codex", "--json"]);
  assert.equal(workflowOption.code, 2);
  assert.equal(workflowOption.value.status, "invalid-input");
});

test("a local workflow without an explicit agent requires target selection", () => {
  const result = capture(["doctor", "--json"]);
  assert.equal(result.code, 3);
  assert.equal(result.value.status, "target-required");
});

test("project scope is recognized but unsupported without writes", () => {
  const result = capture(["setup", "--agent", "codex", "--scope", "project", "--json"]);
  assert.equal(result.code, 3);
  assert.equal(result.value.status, "manual-required");
});

test("human doctor identifies the affected instructions and the evidence level", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "bionic-human-"));
  await writeFile(path.join(root, "AGENTS.md"), "<!-- stark-ai:bionic-reading:start schema=1 -->");
  const result = run(["doctor", "--agent", "codex", "--config-root", root]);
  assert.equal(result.status, 4);
  assert.match(result.stdout, /Personal profile: codex/u);
  assert.match(result.stdout, /Strategy: prompt/u);
  assert.match(result.stdout, /AGENTS\.md: Managed markers/u);
  assert.match(result.stdout, /observed output not-run/u);
});

test("incomplete and repeated target flags cannot select a different profile", () => {
  const missing = capture(["doctor", "--agent", "codex", "--config-root", "--json"]);
  assert.equal(missing.code, 2);
  assert.equal(missing.value.message, "--config-root requires a value");
  const duplicate = run(["doctor", "--agent", "codex", "--agent", "pi"]);
  assert.equal(duplicate.status, 2);
  assert.match(duplicate.stdout, /repeated argument: --agent/u);
});

for (const agent of ["cursor", "chatgpt", "another-client"]) {
  test(`${agent} receives a scoped manual prompt without touching a config root`, async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "bionic-manual-"));
    const root = path.join(directory, "not-created");

    const result = capture([
      "setup",
      "--agent",
      agent,
      "--prefix-ratio",
      "0.6",
      "--config-root",
      root,
      "--json",
    ]);

    assert.equal(result.code, 3);
    assert.equal(result.value.target, null);
    assert.equal(result.value.requestedAgent, agent);
    assert.equal(result.value.status, "manual-required");
    assert.deepEqual(result.value.changedPaths, []);
    assert.match(result.value.nextActions[1], /60%/u);
    await assert.rejects(access(root));
  });
}

test("manual removal and diagnosis describe their respective workflows", () => {
  const remove = capture(["uninstall", "--agent", "cursor", "--json"]);
  assert.match(remove.value.nextActions[0], /Disable.*Cursor user rules/u);
  const doctor = capture(["doctor", "--agent", "chatgpt", "--json"]);
  assert.match(doctor.value.nextActions[0], /Check.*this ChatGPT conversation/u);
});

test("setup rejects the current project Claude directory even when named as a personal root", async () => {
  const project = await mkdtemp(path.join(tmpdir(), "bionic-project-"));
  const root = path.join(project, ".claude");
  const entrypoint = fileURLToPath(new URL("../dist/cli.js", import.meta.url));

  await writeFile(path.join(project, ".git"), "gitdir: ../worktree-metadata");

  for (const cwd of [project, homedir()]) {
    const result = spawnSync(
      process.execPath,
      [entrypoint, "setup", "--agent", "claude-code", "--config-root", root, "--json"],
      { cwd, encoding: "utf-8" },
    );

    assert.equal(result.status, 3);
    assert.equal(JSON.parse(result.stdout).conflicts[0].code, "unsupported-scope");
  }

  await assert.rejects(access(root), { code: "ENOENT" });
});

for (const flags of [["--json"], ["--agent", "pi"], ["--prefix-ratio", "0.7"], ["--dry-run"]]) {
  test(`--version rejects ignored options ${flags.join(" ")}`, () => {
    const result = run(["--version", ...flags]);
    assert.equal(result.status, 2);

    if (flags.includes("--json")) {
      assert.equal(JSON.parse(result.stdout).status, "invalid-input");
    }
  });
}

for (const [label, script, version] of [
  ["stdout", 'process.stdout.write("codex 0.172.0\\n");', "0.172.0"],
  ["stderr", 'process.stderr.write("codex 0.172.0\\n");', "0.172.0"],
  ["nonzero exit", 'process.stdout.write("codex 0.172.0\\n"); process.exit(1);', null],
  ["missing executable", null, null],
  [
    "excess output",
    'process.stdout.write("x".repeat(1024 * 1024 + 1)); process.stderr.write("codex 0.172.0\\n");',
    null,
  ],
] as const) {
  test(
    `host version probing handles ${label}`,
    { skip: process.platform === "win32" },
    async () => {
      const root = await mkdtemp(path.join(tmpdir(), "bionic-version-"));

      try {
        if (script !== null) {
          await writeFile(path.join(root, "codex"), `#!${process.execPath}\n${script}\n`, {
            mode: 0o700,
          });
        }

        const result = probeVersion(root);

        assert.equal(JSON.parse(result.stdout).target.version, version, result.stderr);
      } finally {
        await rm(root, { recursive: true, force: true });
      }
    },
  );
}

test(
  "host version probing terminates a timed-out child",
  { skip: process.platform === "win32", timeout: 15_000 },
  async () => {
    const root = await mkdtemp(path.join(tmpdir(), "bionic-version-timeout-"));
    const stopped = path.join(root, "stopped");

    try {
      await writeFile(
        path.join(root, "codex"),
        [
          `#!${process.execPath}`,
          'const fs = require("node:fs");',
          `process.on("SIGTERM", () => { fs.writeFileSync(${JSON.stringify(stopped)}, String(process.pid)); process.exit(0); });`,
          "setInterval(() => {}, 100);",
        ].join("\n"),
        { mode: 0o700 },
      );

      const result = probeVersion(root);

      assert.equal(JSON.parse(result.stdout).target.version, null, result.stderr);
      const pid = Number(await readFile(stopped, "utf-8"));
      assert.throws(() => process.kill(pid, 0), { code: "ESRCH" });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  },
);

const corruptClaudeState = async (root: string, prior: JsonValue | undefined) => {
  const target: Target = {
    agent: "claude-code",
    version: "2.1.334",
    configRoot: root,
    scope: "user",
    evidence: ["explicit"],
  };

  await writeFile(path.join(root, "settings.json"), '{"outputStyle":"default","other":true}\n');
  const setup = await applyInstallation(await planInstallation({ workflow: "setup", target }));
  assert.equal(setup.status, "configured");
  const file = statePath(target);
  const state = await readState(target);
  assert.ok(state);
  const setting = state.effects.find((effect) => effect.kind === "json-value");
  assert.ok(setting);
  setting.beforeValue = prior;
  await writeFile(file, `${JSON.stringify(state)}\n`);

  return { file, paths: setup.changedPaths };
};

for (const [label, prior] of [
  ["invalid presence type", { present: "yes", value: "default" }],
  ["missing presence", { value: "default" }],
  ["missing prior value", { present: true }],
  ["missing restoration record", undefined],
] as const) {
  test(`Claude doctor and uninstall report ${label} as a state conflict`, async () => {
    const root = await mkdtemp(path.join(tmpdir(), "bionic-cli-claude-state-"));

    try {
      const { file, paths } = await corruptClaudeState(root, prior);
      const before = paths.map((changed) => readFileSync(changed));

      for (const command of ["doctor", "uninstall"]) {
        const result = run([command, "--agent", "claude-code", "--config-root", root, "--json"], {
          ...process.env,
          PATH: root,
        });

        const receipt = JSON.parse(result.stdout);
        assert.equal(result.status, 4, result.stdout);
        assert.equal(receipt.status, "conflict");
        assert.equal(receipt.conflicts[0]?.code, "corrupt-state");
        assert.equal(receipt.conflicts[0]?.target, file);
        assert.deepEqual(receipt.changedPaths, []);
        assert.deepEqual(
          paths.map((changed) => readFileSync(changed)),
          before,
        );
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
}
