import { splitNote } from "../../skills/engineering-workflows/karakeep-knowledge/scripts/knowledge/managed-provenance.mjs";
import assert from "node:assert/strict";
import {
  hash,
  identity,
} from "../../skills/engineering-workflows/karakeep-knowledge/scripts/knowledge/content-identity.mjs";
import * as fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  inspect,
  plan,
  apply,
} from "../../skills/engineering-workflows/karakeep-knowledge/scripts/knowledge/reconcile.mjs";
import { writeJson } from "../../skills/engineering-workflows/karakeep-knowledge/scripts/knowledge/state.mjs";

const addFixtureMethods = function addFixtureMethods(f) {
  const { run, policyFile } = f;

  f.prepare = async (items, { repo, runDir = run } = {}) => {
    await fs.mkdir(runDir, { recursive: true, mode: 0o700 });

    const inspectionFile = path.join(runDir, "inspection.json");
    const intentFile = path.join(runDir, "intent.json");
    const planFile = path.join(runDir, "plan.json");

    const inspection = await inspect({ repo, policy: policyFile, out: inspectionFile });
    await writeJson(intentFile, { schemaVersion: 1, inspectionId: inspection.inspectionId, items });

    const planned = await plan({
      inspection: inspectionFile,
      intent: intentFile,
      policy: policyFile,
      out: planFile,
    });

    return {
      inspection,
      planned,
      inspectionFile,
      intentFile,
      planFile,
      apply: () => apply({ plan: planFile, policy: policyFile, expectPlan: planned.planHash }),
    };
  };

  f.prepareAndApply = async (items, options) => {
    const prepared = await f.prepare(items, options);

    return prepared.apply();
  };

  f.text = async (name = "report.txt", text = "Actual work and measured results.") => {
    await fs.writeFile(path.join(run, name), text, { mode: 0o600 });

    return name;
  };

  return f;
};

const createPolicy = function createPolicy(root, address, credentialFile) {
  return {
    schemaVersion: 1,
    id: "policy",
    revision: "1",
    scope: "collection",
    connection: {
      address,
      accountId: "account",
      credentialFile,
      apiProfile: "karakeep-0.33",
      scopes: ["bookmarks:readwrite", "lists:readwrite", "tags:readwrite", "users:read"],
    },
    stateRoot: path.join(root, "state"),
    writerHost: os.hostname(),
    writeEnabled: true,
    kinds: ["source", "document", "session", "overview", "finding", "dossier", "dataset"],
    operations: ["create", "update", "membership", "tag"],
    listIds: ["list1"],
    tags: { session: ["kind-session"] },
    approvedAggregates: [],
    approval: "Synthetic test grant",
  };
};

export const createFixtureData = async function createFixtureData(root, server, state) {
  const address = `http://127.0.0.1:${server.address().port}`;
  const credentialFile = path.join(root, "auth.env");
  await fs.writeFile(
    credentialFile,
    `KARAKEEP_API_ADDR=${address}\nKARAKEEP_API_KEY=test-secret\n`,
    { mode: 0o600 },
  );

  const p = createPolicy(root, address, credentialFile);

  const policyFile = path.join(root, "policy.json");
  await writeJson(policyFile, p);
  const run = path.join(p.stateRoot, "run");
  await fs.mkdir(run, { recursive: true, mode: 0o700 });

  const f = {
    root,
    p,
    policyFile,
    run,
    objects: state.objects,
    writes: state.writes,
    members: state.members,
    credentialFile,
    requests: state.requests,
    faults: state.faults,
    lose: () => {
      state.loseCreate = true;
    },
    savePolicy: () => writeJson(policyFile, p),
  };

  return addFixtureMethods(f);
};

export const writeGreppyFixtureConfig = async ({
  configFile,
  policyFile,
  componentsFile,
  stateRoot,
  runner,
  knowledgeRoot,
}) => {
  await writeJson(configFile, {
    knowledgeRoot,
    codePolicy: policyFile,
    componentsFile,
    stateRoot,
    codexExecutable: runner,
    agent: {
      enabled: true,
      cooldownSeconds: 3600,
      model: "adopted-fixture-model",
      executableSha256: hash(await fs.readFile(runner)),
    },
  });
};

export const seedGitRemote = async (exec, remote, repo, files) => {
  await exec("git", ["init", "--bare", "--initial-branch=main", remote]);
  await exec("git", ["clone", remote, repo]);
  const git = (...args) => exec("git", ["-C", repo, ...args]);

  await git("config", "user.name", "Fixture");
  await git("config", "user.email", "fixture@example.test");
  const entries = Object.entries(files);

  await Promise.all(entries.map(([name, content]) => fs.writeFile(path.join(repo, name), content)));
  await git("add", "--", ...Object.keys(files));
  await git("commit", "-m", "Initial");
  await git("push", "origin", "main");

  return git;
};

export const assertDependentWritesBlocked = async ({ applyPlan, writes, before, dependentIds }) => {
  const result = await applyPlan();
  assert.deepEqual(
    [result.status, result.results[identity("dossier", "policy", "topic")].status],
    ["pending", "needs_agent"],
  );
  assert.equal(result.results[identity("session", "policy", "referencing")].status, "needs_agent");
  assert.equal(result.results[identity("session", "policy", "independent")].status, "verified");
  const mutations = writes.slice(before);
  assert.equal(
    mutations.filter(
      (w) =>
        w.payload.title === "Derived" ||
        splitNote(w.payload.note).meta?.key === identity("session", "policy", "referencing") ||
        dependentIds.some((id) => w.path.split("/").includes(id)),
    ).length,
    0,
  );
};

export const prepareDependencySource = async (f) => {
  const url = "https://example.test/dependency";

  const b = {
    id: "source",
    title: "Original",
    note: null,
    tags: [],
    content: { type: "link", url },
    captured: "Original content and important tail. ".repeat(5),
  };

  f.objects.set(b.id, b);

  const key = identity("source", url);
  const file = await f.text();

  const source = {
    kind: "source",
    url,
    title: "Original",
    capture: {
      status: "verified",
      contentHash: hash(b.captured),
      reason: "Complete original inspected.",
    },
  };

  f.p.approvedAggregates = [
    { id: "topic", purpose: "Compare", inputKeys: [key], approval: "Test grant" },
  ];
  await f.savePolicy();

  return { url, b, key, file, source };
};
