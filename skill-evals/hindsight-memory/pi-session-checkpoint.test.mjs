import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

const adapter = new URL(
  "../../incubator/skills/engineering-workflows/hindsight-memory/assets/pi-session-checkpoint.js",
  import.meta.url,
);

const fixture = async (t) => {
  assert.ok(existsSync(adapter), "the installed skill must contain the pi checkpoint adapter");
  const { default: register } = await import(adapter);
  const root = mkdtempSync(path.join(tmpdir(), "hindsight-pi-"));
  const output = path.join(root, "checkpoint");
  const executable = path.join(root, "python");
  const policy = path.join(root, "policy.json");
  const transcript = path.join(root, "session.jsonl");
  const originalEnvironment = process.env;

  process.env = {
    ...originalEnvironment,
    HINDSIGHT_PROJECT_MEMORY_PYTHON: executable,
    HINDSIGHT_PROJECT_MEMORY_WORKSPACE_POLICY: policy,
    HINDSIGHT_TEST_CHECKPOINT: output,
  };
  delete process.env.HINDSIGHT_MEMORY_DISABLED;

  t.after(() => {
    process.env = originalEnvironment;
    rmSync(root, { recursive: true, force: true });
  });

  writeFileSync(
    executable,
    '#!/bin/sh\ntest "$2" = "--workspace-policy" || exit 1\ncat > "$HINDSIGHT_TEST_CHECKPOINT"\n',
    { mode: 0o700 },
  );
  const handlers = new Map();

  register({ on: (name, handler) => handlers.set(name, handler) });

  const sessionManager = {
    getSessionFile: () => transcript,
    getSessionId: () => "synthetic-session",
    getLeafId: () => "leaf-1",
  };

  const ctx = { cwd: root, mode: "tui", sessionManager };

  return { ctx, handlers, output, transcript };
};

test("the pi adapter ignores unapproved, ephemeral, and non-interactive sessions", async (t) => {
  const { ctx, handlers, output } = await fixture(t);
  const settled = handlers.get("agent_settled");

  settled({ aborted: false }, { ...ctx, mode: "rpc" });
  settled(
    { aborted: false },
    { ...ctx, sessionManager: { ...ctx.sessionManager, getSessionFile: () => null } },
  );
  process.env.HINDSIGHT_MEMORY_DISABLED = "1";
  settled({ aborted: false }, ctx);
  delete process.env.HINDSIGHT_MEMORY_DISABLED;
  delete process.env.HINDSIGHT_PROJECT_MEMORY_WORKSPACE_POLICY;
  settled({ aborted: false }, ctx);
  assert.equal(existsSync(output), false);
});

test("the pi adapter preserves the settled outcome across shutdown", async (t) => {
  const { ctx, handlers, output, transcript } = await fixture(t);

  handlers.get("agent_settled")({ aborted: true }, ctx);
  assert.deepEqual(JSON.parse(readFileSync(output, "utf-8")), {
    hook_event_name: "Stop",
    source: "pi",
    session_id: "synthetic-session",
    cwd: ctx.cwd,
    transcript_path: transcript,
    leaf_id: "leaf-1",
    completion_status: "aborted",
  });

  handlers.get("session_shutdown")({}, ctx);

  const finalCheckpoint = JSON.parse(readFileSync(output, "utf-8"));

  assert.equal(finalCheckpoint.hook_event_name, "SessionEnd");
  assert.equal(finalCheckpoint.completion_status, "aborted");
});

test("tree navigation does not carry an aborted outcome into the selected branch", async (t) => {
  const { ctx, handlers, output } = await fixture(t);

  handlers.get("agent_settled")({ aborted: true }, ctx);
  ctx.sessionManager.getLeafId = () => "earlier-completed-branch";
  handlers.get("session_tree")({}, ctx);
  handlers.get("session_shutdown")({}, ctx);

  const checkpoint = JSON.parse(readFileSync(output, "utf-8"));

  assert.equal(checkpoint.leaf_id, "earlier-completed-branch");
  assert.equal(checkpoint.completion_status, "checkpoint");
});

test("an empty selected root neither creates nor replaces a checkpoint", async (t) => {
  const { ctx, handlers, output } = await fixture(t);

  ctx.sessionManager.getLeafId = () => null;
  handlers.get("session_shutdown")({}, ctx);
  assert.equal(existsSync(output), false);

  ctx.sessionManager.getLeafId = () => "completed-leaf";
  handlers.get("agent_settled")({ aborted: false }, ctx);
  const previous = readFileSync(output, "utf-8");

  assert.equal(JSON.parse(previous).completion_status, "complete");
  ctx.sessionManager.getLeafId = () => null;
  handlers.get("session_tree")({}, ctx);
  handlers.get("session_shutdown")({}, ctx);
  assert.equal(readFileSync(output, "utf-8"), previous);
});

test("appended metadata keeps the aborted outcome until history navigation", async (t) => {
  const { ctx, handlers, output } = await fixture(t);

  handlers.get("agent_settled")({ aborted: true }, ctx);
  ctx.sessionManager.getLeafId = () => "extension-metadata";
  handlers.get("session_shutdown")({}, ctx);
  assert.equal(JSON.parse(readFileSync(output, "utf-8")).completion_status, "aborted");
});

test("session startup starts with a neutral checkpoint outcome", async (t) => {
  const { ctx, handlers, output } = await fixture(t);

  handlers.get("agent_settled")({ aborted: true }, ctx);
  handlers.get("session_start")({}, ctx);
  handlers.get("session_shutdown")({}, ctx);
  assert.equal(JSON.parse(readFileSync(output, "utf-8")).completion_status, "checkpoint");
});

test("a missing Python executable reports failure without throwing into pi", async (t) => {
  const { ctx, handlers, output } = await fixture(t);
  const stderr = t.mock.method(process.stderr, "write", () => true);

  process.env.HINDSIGHT_PROJECT_MEMORY_PYTHON = path.join(ctx.cwd, "missing-python");
  assert.doesNotThrow(() => handlers.get("agent_settled")({ aborted: false }, ctx));
  assert.equal(existsSync(output), false);
  assert.equal(stderr.mock.calls.length, 1);
  assert.equal(stderr.mock.calls[0].arguments[0], "Hindsight pi checkpoint could not run.\n");
});
