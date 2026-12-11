import assert from "node:assert/strict";
import { inspect } from "../../skills/engineering-workflows/karakeep-knowledge/scripts/knowledge/reconcile.mjs";
import { captureCodeSource } from "../../skills/engineering-workflows/karakeep-knowledge/scripts/knowledge/code-records.mjs";
import {
  readJson,
  writeJson,
} from "../../skills/engineering-workflows/karakeep-knowledge/scripts/knowledge/state.mjs";
import { createFixtureData } from "./helper-fixture-data.mjs";
import { createTestServer } from "./helper-server.mjs";
import * as fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

export const fixture = async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "kk-helper-"));
  await fs.chmod(root, 0o700);

  const objects = new Map();
  const members = new Map();
  const writes = [];
  const requests = [];
  const faults = {};

  const lists = [
    { id: "list1", type: "manual", public: false },
    { id: "list2", type: "manual", public: false },
  ];

  const state = { objects, members, writes, requests, faults, lists, loseCreate: false, next: 0 };
  const server = createTestServer(state);

  await promisify(server.listen).call(server, 0, "127.0.0.1");
  t.after(async () => {
    await promisify(server.close).call(server);
    await fs.rm(root, { recursive: true, force: true });
  });

  return createFixtureData(root, server, state);
};

const sampleCodeRecord = async (policy) => {
  const selection = {
    repoId: "repo-one",
    file: "retry.js",
    symbol: "retry",
    startLine: 1,
    endLine: 3,
  };

  return {
    kind: "code-record",
    id: "retry",
    title: "Bounded retry",
    codeRecord: {
      selection,
      source: await captureCodeSource(policy, selection),
      problem: "Transient failures",
      useCase: "Bounded retry",
      dependencies: ["JavaScript"],
      license: "Synthetic fixture",
      tests: [],
      adaptation: "Supply a retry limit",
      status: "source-checked",
      reviewedAt: "2026-01-01T00:00:00Z",
    },
  };
};

export const codeFixture = async function codeFixture(t, exec) {
  const f = await fixture(t);
  const repo = path.join(f.root, "repo");
  await fs.mkdir(repo);
  await exec("git", ["init", "-q", repo]);
  await fs.writeFile(path.join(repo, "retry.js"), "export function retry() {\n  return 1;\n}\n");
  await exec("git", ["-C", repo, "add", "retry.js"]);
  await exec("git", [
    "-C",
    repo,
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=fixture@example.invalid",
    "commit",
    "-qm",
    "fixture",
  ]);
  f.p.kinds.push("code-record");
  f.p.tags["code-record"] = ["code-reuse"];
  f.p.codeRecords = {
    registryFile: path.join(f.root, "registry.json"),
    roots: [f.root],
    include: ["**/*.js"],
    exclude: ["**/secret*"],
    maxItems: 3,
    maxSeconds: 30,
    approval: "Fixture code-record grant",
  };
  await writeJson(f.p.codeRecords.registryFile, {
    schemaVersion: 1,
    projects: [{ id: "repo-one", name: "fixture", path: repo, status: "active" }],
  });
  await f.savePolicy();
  f.repo = repo;
  f.code = () => sampleCodeRecord(f.p);

  return f;
};

export const inspectBranchDrafts = async (f, repo, g) => {
  await g("switch", "-c", "feature-one");
  await fs.writeFile(path.join(repo, "README.md"), "Draft one.");
  const inspection = path.join(f.run, "inspection.json");
  await inspect({ repo, policy: f.policyFile, out: inspection });
  const data = await readJson(inspection);
  assert.equal(data.source.documents.length, 2);
  assert.equal(
    data.source.documents.find((x) => x.channel === "canonical").text,
    "Canonical knowledge.",
  );
  const draft = data.source.documents.find((x) => x.channel === "draft");
  assert.equal(draft.text, "Draft one.");
  await g("switch", "-c", "feature-two");
  await inspect({ repo, policy: f.policyFile, out: inspection });
  const second = await readJson(inspection);
  assert.notEqual(draft.key, second.source.documents.find((x) => x.channel === "draft").key);

  return { inspection, second };
};
