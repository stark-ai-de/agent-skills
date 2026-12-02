import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const run = (argv: string[]) => {
  const entrypoint = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
  const result = spawnSync(process.execPath, [entrypoint, ...argv], { encoding: "utf-8" });
  assert.ifError(result.error);

  return result;
};

const capture = (argv: string[]) => {
  const result = run(argv);

  return { code: result.status, value: JSON.parse(result.stdout) };
};

test("prompt JSON is one structured document", () => {
  const result = capture(["prompt", "--prefix-ratio", "0.6", "--min-word-length", "4", "--json"]);

  assert.equal(result.code, 0);
  assert.deepEqual(result.value.options, {
    prefixRatio: 0.6,
    minWordLength: 4,
  });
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
