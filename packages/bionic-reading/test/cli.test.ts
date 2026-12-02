import assert from "node:assert/strict";
import test from "node:test";
import { runCli } from "../src/cli.js";

async function capture(argv: string[]): Promise<{ code: number; value: unknown }> {
  let output = "";
  const original = process.stdout.write.bind(process.stdout);
  process.stdout.write = ((chunk: string | Uint8Array) => {
    output += chunk.toString();
    return true;
  }) as typeof process.stdout.write;
  try {
    return { code: await runCli(argv), value: JSON.parse(output) as unknown };
  } finally {
    process.stdout.write = original;
  }
}

test("prompt JSON is one structured document", async () => {
  const result = await capture([
    "prompt",
    "--prefix-ratio",
    "0.6",
    "--min-word-length",
    "4",
    "--json",
  ]);
  assert.equal(result.code, 0);
  assert.deepEqual((result.value as { options: unknown }).options, {
    prefixRatio: 0.6,
    minWordLength: 4,
  });
});

test("a local workflow without an explicit agent requires target selection", async () => {
  const result = await capture(["doctor", "--json"]);
  assert.equal(result.code, 3);
  assert.equal((result.value as { status: string }).status, "target-required");
});

test("project scope is recognized but unsupported without writes", async () => {
  const result = await capture(["setup", "--agent", "codex", "--scope", "project", "--json"]);
  assert.equal(result.code, 3);
  assert.equal((result.value as { status: string }).status, "manual-required");
});
