import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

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
  assert.deepEqual(operation.args, ["install", "npm:@stark-ai/bionic-reading@0.1.0"]);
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

const registered = () => {
  type Transformer = (
    markdown: string,
    context: { messageType: string; isStreaming: boolean },
  ) => string;

  interface Command {
    handler: (args: string) => Promise<void>;
  }

  let transformer: Transformer | undefined;
  let command: Command | undefined;
  let options: { messageTypes?: string[] } | undefined;
  register({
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
  assert.ok(transformer);
  assert.ok(command);

  return { transformer, command, options };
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
  const { transformer, command } = registered();
  await command.handler("off");
  assert.equal(
    transformer("ordinary words", { messageType: "assistant", isStreaming: false }),
    "ordinary words",
  );
  await command.handler("on");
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

  const previous = process.env.PI_CODING_AGENT_DIR;
  process.env.PI_CODING_AGENT_DIR = directory;

  try {
    const { transformer, command } = registered();
    const context = { messageType: "assistant", isStreaming: false };
    assert.equal(transformer("Reading", context), "Reading");
    await command.handler("on");
    assert.equal(transformer("Reading", context), "**Re**ading");
    assert.equal(await readFile(file, "utf-8"), saved);
  } finally {
    if (previous === undefined) {
      delete process.env.PI_CODING_AGENT_DIR;
    } else {
      process.env.PI_CODING_AGENT_DIR = previous;
    }
  }
});
