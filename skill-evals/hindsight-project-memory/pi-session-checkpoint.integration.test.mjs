import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { setFixtureEnvironment } from "./checkpoint-fixture-environment.mjs";

import register from "../../skills/engineering-workflows/hindsight-project-memory/assets/pi-session-checkpoint.js";

const scripts = fileURLToPath(
  new URL("../../skills/engineering-workflows/hindsight-project-memory/scripts/", import.meta.url),
);

const sessionId = "12345678-1234-1234-1234-123456789abc";
const startedAt = "2000-01-02T10:00:00Z";

const run = (command, args, input) => {
  const result = spawnSync(command, args, { input, encoding: "utf-8", timeout: 5000 });

  assert.equal(result.status, 0, result.error?.message ?? result.stderr);

  return result.stdout;
};

const message = (id, parentId, role, text) => ({
  type: "message",
  id,
  parentId,
  timestamp: startedAt,
  message: { role, stopReason: "stop", content: [{ type: "text", text }] },
});

const workspacePolicy = (root, repository, sessions, state) => ({
  schemaVersion: 1,
  kind: "hindsight-workspace",
  enabled: true,
  roots: [path.dirname(repository)],
  exclude: [],
  worktrees: {},
  repositories: {},
  bankPrefix: "test",
  sessionsRoots: { pi: [sessions] },
  stateRoot: state,
  runtimeEnv: path.join(root, "unused-runtime.env"),
  privatePolicyFile: path.join(scripts, "private_policy.py"),
  endpoint: "http://127.0.0.1:18888",
  container: "synthetic-hindsight",
  image: `ghcr.io/vectorize-io/hindsight:1.2.1@sha256:${"a".repeat(64)}`,
  consent: { status: "recorded", contentScope: "compact-session-outcomes" },
});

const privateWorkspace = (t) => {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "hindsight-pi-integration-")));
  const repository = path.join(root, "workspace", "project with spaces");
  const sessions = path.join(root, "sessions");
  const state = path.join(root, "state");
  const policyFile = path.join(root, "workspace.json");
  const transcript = path.join(sessions, "session.jsonl");
  const activation = path.join(state, "activation.json");

  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(repository, { recursive: true });
  mkdirSync(sessions);
  mkdirSync(state, { mode: 0o700 });
  run("git", ["init", "--quiet", repository]);

  const policy = workspacePolicy(root, repository, sessions, state);
  const savePolicy = () => writeFileSync(policyFile, JSON.stringify(policy), { mode: 0o600 });

  savePolicy();
  // A synthetic local grant exercises capture only, never service qualification.
  writeFileSync(
    activation,
    JSON.stringify({
      schemaVersion: 1,
      enabledAt: "2000-01-01T00:00:00+00:00",
      bindingSha256: "a".repeat(64),
    }),
    { mode: 0o600 },
  );

  const queueFiles = () => {
    const queue = path.join(state, "queue");

    return existsSync(queue)
      ? readdirSync(queue)
          .filter((name) => name.endsWith(".json"))
          .map((name) => path.join(queue, name))
      : [];
  };

  return { repository, transcript, activation, policyFile, policy, savePolicy, queueFiles };
};

const connectAdapter = (t, { repository, transcript, policyFile }) => {
  setFixtureEnvironment(t, {
    PYTHONDONTWRITEBYTECODE: "1",
    HINDSIGHT_PROJECT_MEMORY_PYTHON: run("python3", [
      "-c",
      "import sys; print(sys.executable)",
    ]).trim(),
    HINDSIGHT_PROJECT_MEMORY_WORKSPACE_POLICY: policyFile,
    HINDSIGHT_MEMORY_DISABLED: undefined,
  });

  const handlers = new Map();

  register({ on: (name, handler) => handlers.set(name, handler) });

  const ctx = {
    cwd: repository,
    mode: "tui",
    sessionManager: {
      getSessionFile: () => transcript,
      getSessionId: () => sessionId,
      getLeafId: () => "selected",
    },
  };

  return { handlers, ctx };
};

const fixture = (t) => {
  const workspace = privateWorkspace(t);
  const { repository, transcript } = workspace;

  const records = [
    { type: "session", version: 3, id: sessionId, cwd: repository, timestamp: startedAt },
    message("request", null, "user", "Repair the parser"),
    message("selected", "request", "assistant", "The parser regression passes."),
    message("discarded", "request", "assistant", "An unselected alternative."),
  ];

  const saveTranscript = () =>
    writeFileSync(transcript, `${records.map((record) => JSON.stringify(record)).join("\n")}\n`, {
      mode: 0o600,
    });

  saveTranscript();

  return {
    ...workspace,
    ...connectAdapter(t, workspace),
    records,
    saveTranscript,
  };
};

const readOutcomes = (checkpoint) => {
  const program = `import json, sys
sys.path.insert(0, sys.argv[1])
from session_parser import parse, snapshot
record = json.load(sys.stdin)
raw = snapshot(record["transcript_path"], record["byte_length"])
assert len(raw) == record["byte_length"], "reader must honor the queued byte cutoff"
_, outcomes = parse(raw,
    record["session_id"], record["source"], record["leaf_id"],
    completion_status=record["completion_status"], checkpoint_at=record["checkpoint_at"],
    aborted_leaf_ids=record.get("aborted_leaf_ids"))
print(json.dumps([json.loads(item["content"])["outcome"] for item in outcomes]))
`;

  return JSON.parse(run("python3", ["-B", "-c", program, scripts], JSON.stringify(checkpoint)));
};

test("the installed Pi adapter queues a private reference for the real reader's selected branch", (t) => {
  const { ctx, handlers, transcript, repository, queueFiles } = fixture(t);
  const capturedBytes = statSync(transcript).size;

  handlers.get("agent_settled")({ aborted: false }, ctx);
  const files = queueFiles();

  assert.equal(files.length, 1);
  const raw = readFileSync(files[0], "utf-8");
  const checkpoint = JSON.parse(raw);

  assert.equal(statSync(files[0]).mode % 0o1000, 0o600);
  assert.equal(checkpoint.source, "pi");
  assert.equal(checkpoint.session_id, sessionId);
  assert.equal(checkpoint.transcript_path, transcript);
  assert.equal(checkpoint.byte_length, capturedBytes);
  assert.equal(checkpoint.leaf_id, "selected");
  assert.equal(checkpoint.completion_status, "complete");
  assert.equal(checkpoint.repository.projectRoot, repository);
  assert.match(checkpoint.repository.bankId, /^test-[a-f0-9]{24}$/u);
  assert.doesNotMatch(raw, /regression passes|unselected alternative/u);
  appendFileSync(
    transcript,
    `${JSON.stringify(message("later", "selected", "assistant", "An uncaptured later outcome."))}\n`,
  );
  assert.deepEqual(readOutcomes(checkpoint), ["The parser regression passes."]);
});

test("tree navigation after an abort preserves the selected branch's completed outcome", (t) => {
  const { ctx, handlers, records, saveTranscript, queueFiles } = fixture(t);

  records.push(
    message("next-request", "selected", "user", "Try the next change"),
    message("aborted", "next-request", "assistant", "An interrupted change."),
  );
  saveTranscript();
  ctx.sessionManager.getLeafId = () => "aborted";
  handlers.get("agent_settled")({ aborted: true }, ctx);
  const [queued] = queueFiles();

  assert.ok(queued, "the real hook must queue the aborted checkpoint");
  assert.equal(JSON.parse(readFileSync(queued, "utf-8")).completion_status, "aborted");
  assert.deepEqual(readOutcomes(JSON.parse(readFileSync(queued, "utf-8"))), [
    "The parser regression passes.",
  ]);
  ctx.sessionManager.getLeafId = () => "selected";
  handlers.get("session_tree")?.({}, ctx);
  handlers.get("session_shutdown")({}, ctx);
  assert.deepEqual(queueFiles(), [queued], "shutdown replaces the same session reference");
  const checkpoint = JSON.parse(readFileSync(queued, "utf-8"));

  assert.equal(checkpoint.leaf_id, "selected");
  assert.equal(checkpoint.completion_status, "checkpoint");
  assert.deepEqual(readOutcomes(checkpoint), ["The parser regression passes."]);
});

test("real workspace policy exclusion and missing activation prevent intake", (t) => {
  const { ctx, handlers, policy, savePolicy, activation, queueFiles } = fixture(t);

  policy.exclude = [ctx.cwd];
  savePolicy();
  handlers.get("agent_settled")({ aborted: false }, ctx);
  assert.deepEqual(queueFiles(), []);
  policy.exclude = [];
  savePolicy();
  rmSync(activation);
  handlers.get("agent_settled")({ aborted: false }, ctx);
  assert.deepEqual(queueFiles(), []);
});

test("an empty Pi root does not queue the latest persisted alternative", (t) => {
  const { ctx, handlers, queueFiles } = fixture(t);

  ctx.sessionManager.getLeafId = () => null;
  handlers.get("session_shutdown")({}, ctx);
  assert.deepEqual(queueFiles(), []);

  ctx.sessionManager.getLeafId = () => "selected";
  handlers.get("agent_settled")({ aborted: false }, ctx);
  const [queued] = queueFiles();
  const earlier = readFileSync(queued, "utf-8");

  ctx.sessionManager.getLeafId = () => null;
  handlers.get("session_tree")({}, ctx);
  handlers.get("session_shutdown")({}, ctx);
  assert.deepEqual(queueFiles(), [queued]);
  assert.equal(readFileSync(queued, "utf-8"), earlier);
});

test("reloading Pi does not turn an aborted settled result into a completed outcome", (t) => {
  const { ctx, handlers, queueFiles } = fixture(t);

  handlers.get("agent_settled")({ aborted: true }, ctx);
  handlers.get("session_shutdown")({}, ctx);
  const [queued] = queueFiles();

  assert.deepEqual(readOutcomes(JSON.parse(readFileSync(queued, "utf-8"))), []);
  const reloaded = new Map();

  register({ on: (name, handler) => reloaded.set(name, handler) });
  reloaded.get("session_start")({ reason: "reload" }, ctx);
  reloaded.get("session_shutdown")({}, ctx);

  assert.deepEqual(readOutcomes(JSON.parse(readFileSync(queued, "utf-8"))), []);
});

const runIntake = (checkpoint, policyFile, queued) => {
  const { runtimeEnv } = JSON.parse(readFileSync(policyFile, "utf-8"));

  writeFileSync(runtimeEnv, "HINDSIGHT_API_TENANT_API_KEY=synthetic-token\n", {
    mode: 0o600,
  });

  const program = `import json, sys
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
sys.path.insert(0, sys.argv[1])
import weekly, worker, workspace_scope
from session_parser import timestamp
record = json.load(sys.stdin)
queued = Path(sys.argv[3])
original = queued.read_bytes()
jobs, retained = [], []

def request(endpoint, body=None):
    assert queued.read_bytes() == original, "queue must survive until retain and readback succeed"
    if endpoint == "/memories":
        assert body["async"] is False
        retained.extend(json.loads(item["content"])["outcome"] for item in body["items"])
        return {"success": True, "async": False}
    assert endpoint.startswith("/documents/outcome-")
    return {"id": endpoint.removeprefix("/documents/"), "memory_unit_count": 1}

def dispatch(args, token, action, extra, transcript=None):
    assert action == "ingest"
    jobs.append(args.memory_job)
    return worker.ingest(transcript, record["session_id"], job=args.memory_job)

args = SimpleNamespace(workspace_policy=Path(sys.argv[2]), policy=None,
    docker="unused", compose="unused", worker="unused", mode="intake",
    max_sessions=8, max_seconds=20)
with patch.object(workspace_scope, "active", return_value=timestamp(record["enabled_at"])), \\
     patch.object(weekly, "call_worker", side_effect=dispatch), \\
     patch.object(worker, "request", side_effect=request):
    result = weekly.run(args)
print(json.dumps({"result": result, "jobs": jobs, "retained": retained}))
`;

  return JSON.parse(
    run("python3", ["-B", "-c", program, scripts, policyFile, queued], JSON.stringify(checkpoint)),
  );
};

test("production intake admits a delayed selected Pi leaf and acknowledges only its outcomes", (t) => {
  const { ctx, handlers, records, saveTranscript, transcript, policyFile, queueFiles } = fixture(t);

  records.splice(2);
  saveTranscript();
  handlers.get("agent_settled")({ aborted: false }, ctx);
  const [queued] = queueFiles();
  const checkpoint = JSON.parse(readFileSync(queued, "utf-8"));

  assert.equal(checkpoint.leaf_id, "selected");
  records.push(
    message("selected", "request", "assistant", "A delayed approved outcome."),
    message("alternative", "request", "assistant", "An unselected outcome."),
    {
      ...message("future", "selected", "assistant", "An uncaptured future outcome."),
      timestamp: new Date(Date.parse(checkpoint.checkpoint_at) + 60_000).toISOString(),
    },
  );
  saveTranscript();
  const persistedBytes = statSync(transcript).size;

  assert.ok(persistedBytes > checkpoint.byte_length);
  const intake = runIntake(checkpoint, policyFile, queued);

  assert.equal(intake.result.status, "complete");
  assert.equal(intake.result.retained_outcomes, 1);
  assert.deepEqual(
    intake.jobs.map((job) => [
      job.byte_length,
      job.checkpoint_at,
      job.leaf_id,
      job.completion_status,
    ]),
    [[persistedBytes, checkpoint.checkpoint_at, checkpoint.leaf_id, checkpoint.completion_status]],
  );
  assert.deepEqual(intake.retained, ["A delayed approved outcome."]);
  assert.deepEqual(queueFiles(), []);
});

test("Pi custom session IDs with dots survive checkpoint, intake and readback", (t) => {
  const { ctx, handlers, records, saveTranscript, policyFile, queueFiles } = fixture(t);
  const customId = "release.2026";

  records[0].id = customId;
  ctx.sessionManager.getSessionId = () => customId;
  saveTranscript();
  handlers.get("agent_settled")({ aborted: false }, ctx);
  const [queued] = queueFiles();

  assert.ok(queued, "a valid Pi custom ID must produce a checkpoint");
  const checkpoint = JSON.parse(readFileSync(queued, "utf-8"));

  assert.equal(checkpoint.session_id, customId);
  assert.match(path.basename(queued), /^pi-[a-f0-9]{64}\.json$/u);
  const intake = runIntake(checkpoint, policyFile, queued);

  assert.equal(intake.result.status, "complete");
  assert.equal(intake.result.retained_outcomes, 1);
  assert.deepEqual(intake.retained, ["The parser regression passes."]);
  assert.deepEqual(queueFiles(), []);
});
