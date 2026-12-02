import assert from "node:assert/strict";
import test from "node:test";

import register from "../src/pi.js";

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
