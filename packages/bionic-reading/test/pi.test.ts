import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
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

test("Pi registers an assistant-only transformer with a defensive check", () => {
  let transformer:
    | ((markdown: string, context: { messageType: string; isStreaming: boolean }) => string)
    | undefined;

  let options: unknown;
  register({
    registerMarkdownTransformer(callback: typeof transformer, supplied: unknown) {
      transformer = callback;
      options = supplied;
    },
    registerCommand() {},
  } as never);
  assert.deepEqual(options, { messageTypes: ["assistant"] });
  assert.ok(transformer);
  assert.equal(
    transformer("ordinary words", { messageType: "user", isStreaming: false }),
    "ordinary words",
  );
  assert.notEqual(
    transformer("ordinary words", { messageType: "assistant", isStreaming: false }),
    "ordinary words",
  );
});

test("Pi session controls toggle without persistence", () => {
  let transformer:
    | ((markdown: string, context: { messageType: string; isStreaming: boolean }) => string)
    | undefined;

  const commands = new Map<string, (args: string) => unknown>();
  register({
    registerMarkdownTransformer(callback: typeof transformer) {
      transformer = callback;
    },
    registerCommand(name: string, command: { handler(args: string): unknown }) {
      commands.set(name, (args) => command.handler(args));
    },
  } as never);
  assert.ok(transformer);
  commands.get("bionic")?.("off");
  assert.equal(
    transformer("ordinary words", { messageType: "assistant", isStreaming: false }),
    "ordinary words",
  );
  commands.get("bionic")?.("on");
  assert.notEqual(
    transformer("ordinary words", { messageType: "assistant", isStreaming: false }),
    "ordinary words",
  );
});

test("Pi applies its measured synchronous cutoff without changing the core limit", () => {
  let transformer:
    | ((markdown: string, context: { messageType: string; isStreaming: boolean }) => string)
    | undefined;

  register({
    registerMarkdownTransformer(callback: typeof transformer) {
      transformer = callback;
    },
    registerCommand() {},
  } as never);
  assert.ok(transformer);
  const exact = "Reading ".repeat(Math.floor(PI_MAX_SYNCHRONOUS_MARKDOWN_BYTES / 8));
  assert.equal(Buffer.byteLength(exact, "utf-8"), PI_MAX_SYNCHRONOUS_MARKDOWN_BYTES);
  assert.notEqual(transformer(exact, { messageType: "assistant", isStreaming: false }), exact);
  const over = `${exact}x`;
  assert.equal(transformer(over, { messageType: "assistant", isStreaming: false }), over);
  assert.equal(transformer(over, { messageType: "assistant", isStreaming: true }), over);
});
