import { writeGreppyFixtureConfig } from "./helper-fixture-data.mjs";
import { status } from "../../skills/engineering-workflows/karakeep-knowledge/scripts/knowledge/collection-status.mjs";
import { captureCodeSource, sanitizeCodeRemote, normalizeCodeRecord } from "../../skills/engineering-workflows/karakeep-knowledge/scripts/knowledge/code-records.mjs";
import { fixture } from "./helper-fixture.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import {
  inspect,
  plan,
  apply,
  resume,
  check,
} from "../../skills/engineering-workflows/karakeep-knowledge/scripts/knowledge/reconcile.mjs";
import { splitNote } from "../../skills/engineering-workflows/karakeep-knowledge/scripts/knowledge/managed-provenance.mjs";
import { writeJson, readJson, readPrivate } from "../../skills/engineering-workflows/karakeep-knowledge/scripts/knowledge/state.mjs";
import { hash, identity } from "../../skills/engineering-workflows/karakeep-knowledge/scripts/knowledge/content-identity.mjs";
import {
  lock,
  locations,
  loadStore,
} from "../../skills/engineering-workflows/karakeep-knowledge/scripts/knowledge/collection-store.mjs";
import { loadPolicy } from "../../skills/engineering-workflows/karakeep-knowledge/scripts/knowledge/collection-policy.mjs";
import {
  literal,
  origin,
  credentials,
} from "../../skills/engineering-workflows/karakeep-knowledge/scripts/knowledge/connection-credentials.mjs";
import { Karakeep } from "../../skills/engineering-workflows/karakeep-knowledge/scripts/knowledge/karakeep.mjs";
import {
  snapshot,
  git,
} from "../../skills/engineering-workflows/karakeep-knowledge/scripts/knowledge/git.mjs";

const exec = promisify(execFile);
const recordsAdapter = process.env.GREPPY_TEST_RECORDS_ADAPTER;
const greppyTest = recordsAdapter ? test : test.skip;

const helper = fileURLToPath(
  new URL(
    "../../skills/engineering-workflows/karakeep-knowledge/scripts/knowledge.mjs",
    import.meta.url,
  ),
);

const assertStatus = async (result, expected) => {
  const { status: actualStatus } = await result;

  assert.equal(actualStatus, expected);
};

const report = (contentFile, id = "session-one") => ({
  kind: "session",
  id,
  title: "Work report",
  contentFile,
  references: [],
});

test("literal secrets match shell-literal parsing without executing substitutions", () => {
  assert.equal(literal("'literal $(never-run)' # comment"), "literal $(never-run)");
  assert.equal(literal('"a\\$b"'), "a\\$b");
  assert.equal(literal("one\\ two"), "one two");
  assert.throws(() => literal("one two"));
  assert.throws(() => literal("'unfinished"));
  assert.throws(() => origin("https://example.com"));
  assert.throws(() => origin("https://karakeep.localhost"));
  assert.throws(() => origin("http://localhost/path"));
});

test("private credentials reject symlinks and permissive files", async (t) => {
  const f = await fixture(t);
  await fs.chmod(f.credentialFile, 0o644);
  await assert.rejects(credentials(f.p.connection), (e) => e.code === "private_file");
  await fs.chmod(f.credentialFile, 0o600);
  const link = path.join(f.root, "link");
  await fs.symlink(f.credentialFile, link);
  await assert.rejects(readPrivate(link), (e) => e.code === "invalid_path");
});

test("inspect and plan are read-only; repeat preserves identity with no remote writes", async (t) => {
  const f = await fixture(t);
  const file = await f.text();
  const run = await f.prepare([report(file)]);

  assert.equal(f.writes.length, 0);
  await assertStatus(run.apply(), "complete");

  const before = f.writes.length;
  const [id] = [...f.objects.keys()];

  const second = await f.prepare([report(file)]);
  assert.equal(second.planned.operations[0].status, "unchanged");
  await second.apply();
  assert.equal(f.writes.length, before);
  assert.deepEqual([...f.objects.keys()], [id]);
  assert.deepEqual([...f.members.get(id)], ["list1"]);
});

test("human note additions survive while managed text edits become conflicts", async (t) => {
  const f = await fixture(t);
  const file = await f.text();

  await f.prepareAndApply([report(file)]);
  const [b] = [...f.objects.values()];
  b.note = `Human note\n\n${b.note}\nHuman suffix`;
  await f.text(file, "Revised facts.");
  await f.prepareAndApply([report(file)]);
  assert.ok(b.note.startsWith("Human note"));
  assert.ok(b.note.endsWith("Human suffix"));
  b.content.text = "Human text edit";
  const conflict = await f.prepare([report(file)]);
  assert.equal(conflict.planned.operations[0].status, "conflict");
  const count = f.writes.length;
  await assertStatus(conflict.apply(), "pending");
  assert.equal(f.writes.length, count);
});

test("changed input, tampered plan, wrong account and read-only key never silently write", async (t) => {
  const f = await fixture(t);
  const file = await f.text();
  const r = await f.prepare([report(file)]);

  await f.text(file, "Changed after plan");
  await assert.rejects(r.apply(), (e) => e.code === "needs_replan");
  assert.equal(f.writes.length, 0);
  await fs.writeFile(
    f.credentialFile,
    `KARAKEEP_API_ADDR=${f.p.connection.address}\nKARAKEEP_API_KEY=wrong-secret\n`,
    { mode: 0o600 },
  );
  await assert.rejects(f.prepare([report(file)]), (e) => e.code === "account");
  await fs.writeFile(
    f.credentialFile,
    `KARAKEEP_API_ADDR=${f.p.connection.address}\nKARAKEEP_API_KEY=read-secret\n`,
    { mode: 0o600 },
  );
  const read = await f.prepare([report(file)]);
  await assert.rejects(read.apply(), (e) => e.code === "http_403");
  assert.equal(f.objects.size, 0);
});

test("uncertain create resumes by its persisted identity without a duplicate", async (t) => {
  const f = await fixture(t);
  const file = await f.text();
  const r = await f.prepare([report(file)]);

  f.lose();
  await assert.rejects(r.apply(), (e) => e.code === "unreachable");
  assert.equal(f.objects.size, 1);
  const result = await resume({ operation: r.planned.operation, policy: f.policyFile });
  assert.equal(result.status, "complete");
  assert.equal(f.objects.size, 1);
  const repeat = await f.prepare([report(file)]);
  await repeat.apply();
  assert.equal(f.objects.size, 1);
});

test("shared sources preserve human fields, all memberships and complete content", async (t) => {
  const f = await fixture(t);

  const b = {
    id: "human",
    title: "Human title",
    note: "Human note",
    content: { type: "link", url: "https://example.test/article?a=1#part" },
    tags: [],
    captured: `${"Original article. ".repeat(25)}Important tail.`,
  };

  f.objects.set(b.id, b);

  const input = {
    kind: "source",
    url: b.content.url,
    title: "Proposed title",
    capture: {
      status: "verified",
      contentHash: hash(b.captured),
      reason: "Complete article including tail inspected.",
    },
  };

  await f.prepareAndApply([input]);
  f.p.listIds = ["list2"];
  f.p.revision = "2";
  await f.savePolicy();
  await f.prepareAndApply([input]);
  assert.equal(f.objects.size, 1);
  assert.equal(b.title, "Human title");
  assert.equal(b.note, "Human note");
  assert.deepEqual([...f.members.get(b.id)].toSorted(), ["list1", "list2"]);
  const capture = await readJson(path.join(f.run, "captures", "human.json"));
  assert.ok(capture.text.endsWith("Important tail."));
});

test("capture existence alone stays pending until the agent assesses content", async (t) => {
  const f = await fixture(t);
  const input = { kind: "source", url: "https://example.test/new", title: "New source" };

  const result = await f.prepareAndApply([input]);
  assert.equal(result.status, "pending");
  const [b] = [...f.objects.values()];
  b.captured = "The actual article is now available.";
  const r = await f.prepare([input]);
  assert.equal(r.planned.operations[0].evidence.status, "needs_agent");
  input.capture = {
    status: "verified",
    contentHash: hash(b.captured),
    reason: "Article inspected.",
  };
  await assertStatus(f.prepareAndApply([input]), "complete");
  assert.equal(f.objects.size, 1);
});

test("new dossiers remain proposals and original-input hashes constrain approved aggregates", async (t) => {
  const f = await fixture(t);
  const file = await f.text();
  const session = report(file);

  await f.prepareAndApply([session]);

  const key = identity("session", "policy", "session-one");

  const dossier = {
    kind: "dossier",
    id: "topic",
    title: "Dossier",
    contentFile: file,
    purpose: "Compare evidence",
    inputs: [{ key, contentHash: hash("Actual work and measured results.") }],
  };

  const proposed = await f.prepare([dossier]);
  assert.equal(proposed.planned.operations[0].status, "proposal");
  const count = f.writes.length;
  await proposed.apply();
  assert.equal(f.writes.length, count);
  f.p.approvedAggregates = [
    { id: "topic", purpose: "Compare evidence", inputKeys: [key], approval: "Explicit approval" },
  ];
  f.p.revision = "2";
  await f.savePolicy();
  await f.prepareAndApply([dossier]);
  assert.equal(f.objects.size, 2);
  dossier.inputs[0].contentHash = "0".repeat(64);
  await assert.rejects(f.prepare([dossier]), (e) => e.code === "lineage");
});

test("exclusive writer lock does not get stolen and disabled policy prevents membership writes", async (t) => {
  const f = await fixture(t);
  const release = await lock(f.p);

  await assert.rejects(lock(f.p), (e) => e.code === "locked");
  await release();
  const file = await f.text();
  f.p.writeEnabled = false;
  await f.savePolicy();
  const r = await f.prepare([report(file)]);
  await assert.rejects(r.apply(), (e) => e.code === "policy");
  assert.equal(f.writes.length, 0);
});

test("canonical and branch drafts stay separate; stale snapshots are rejected", async (t) => {
  const f = await fixture(t);
  const repo = path.join(f.root, "repo");
  const remote = path.join(f.root, "remote.git");

  await fs.mkdir(repo);
  await exec("git", ["init", "--bare", "--initial-branch=main", remote]);
  await exec("git", ["init", "--initial-branch=main", repo]);
  const g = (...args) => exec("git", ["-C", repo, ...args]);
  await g("config", "user.name", "Fixture");
  await g("config", "user.email", "fixture@example.test");
  await fs.writeFile(path.join(repo, "README.md"), "Canonical knowledge.");
  await fs.writeFile(path.join(repo, "secret.txt"), "Excluded.");
  await g("add", ".");
  await g("commit", "-m", "Initial");
  await g("remote", "add", "origin", remote);
  await g("push", "origin", "main");
  f.p.scope = "project";
  f.p.repo = { id: "example/repo", remote, branch: "main", include: ["README.md"], exclude: [] };
  f.p.revision = "2";
  await f.savePolicy();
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

  const items = second.source.documents.map((d) => ({
    kind: "document",
    documentKey: d.key,
    title: d.channel,
    coverage: { contentHash: d.contentHash, allDirectReferencesReviewed: true },
    references: [],
  }));

  await writeJson(path.join(f.run, "intent.json"), {
    schemaVersion: 1,
    inspectionId: second.id,
    items,
  });

  const planned = await plan({
    inspection,
    intent: path.join(f.run, "intent.json"),
    policy: f.policyFile,
    out: path.join(f.run, "plan.json"),
  });

  await fs.writeFile(path.join(repo, "README.md"), "Changed while planning.");
  await assert.rejects(
    apply({ plan: planned.plan, policy: f.policyFile, expectPlan: planned.planHash }),
    (e) => e.code === "needs_replan",
  );
  assert.equal(f.writes.length, 0);
});

test("startup without configuration is a read-only needs_setup result; CLI validates options", async (t) => {
  const f = await fixture(t);
  const result = await check({ repo: f.root, config: path.join(f.root, "missing.json") });

  assert.equal(result.status, "needs_setup");
  assert.equal(f.writes.length, 0);

  const out = await exec(process.execPath, [
    helper,
    "check",
    "--repo",
    f.root,
    "--config",
    path.join(f.root, "missing.json"),
  ]);

  assert.equal(JSON.parse(out.stdout).status, "needs_setup");
  await assert.rejects(
    exec(process.execPath, [helper, "check", "--repo", f.root, "--unknown", "value"]),
  );
});

test("unadopted startup reports available reads and disabled sync without enrolling or writing", async (t) => {
  const f = await fixture(t);
  await exec("git", ["init", f.root]);
  const descriptor = path.join(f.root, "config.json");
  await writeJson(descriptor, { schemaVersion: 1, projects: [], collectionPolicy: f.policyFile });
  const result = await check({ repo: f.root, config: descriptor });
  assert.equal(result.status, "ready");
  assert.equal(result.connection, "ready");
  assert.equal(result.sync, "not_enabled");
  assert.equal(f.writes.length, 0);
});

test("a missing project remote still allows the configured collection read check", async (t) => {
  const f = await fixture(t);
  await exec("git", ["init", f.root]);
  const projectFile = path.join(f.root, "project.json");
  await writeJson(projectFile, {
    ...f.p,
    scope: "project",
    repo: {
      id: "example/project",
      remote: "https://example.test/project.git",
      remoteName: "upstream",
      branch: "main",
      include: ["README.md"],
      exclude: [],
    },
  });
  const config = path.join(f.root, "config.json");
  await writeJson(config, {
    schemaVersion: 1,
    projects: [{ remote: "https://example.test/project.git", policy: projectFile }],
    collectionPolicy: f.policyFile,
  });
  const result = await check({ repo: f.root, config });
  assert.equal(result.status, "ready");
  assert.equal(result.connection, "ready");
  assert.equal(result.sync, "not_enabled");
  assert.equal(f.writes.length, 0);
});

test("an unconfigured or unreachable collection is not reported as read ready", async (t) => {
  const f = await fixture(t);
  await exec("git", ["init", f.root]);
  const config = path.join(f.root, "config.json");
  await writeJson(config, { schemaVersion: 1, projects: [] });
  const missing = await check({ repo: f.root, config });
  assert.equal(missing.status, "needs_setup");
  assert.equal(missing.connection, "not_configured");
  assert.equal(missing.sync, "not_enabled");
  await writeJson(config, { schemaVersion: 1, projects: [], collectionPolicy: f.policyFile });
  t.mock.method(globalThis, "fetch", async () => {
    throw new TypeError("private endpoint must not leak", {
      cause: Object.assign(new Error("private details"), { code: "ECONNREFUSED" }),
    });
  });
  const unavailable = await check({ repo: f.root, config });
  assert.equal(unavailable.status, "unreachable");
  assert.equal(unavailable.connection, "unreachable");
  assert.equal(unavailable.sync, "not_enabled");
  assert.ok(!JSON.stringify(unavailable).includes("private"));
  assert.equal(f.writes.length, 0);
});

test("unrelated missing policies do not block reads but a matching missing policy stays an error", async (t) => {
  const f = await fixture(t);
  await exec("git", ["init", f.root]);
  const remote = "https://example.test/active.git";
  await exec("git", ["-C", f.root, "remote", "add", "upstream", remote]);
  const config = path.join(f.root, "config.json");
  const missingPolicy = path.join(f.root, "missing-policy.json");
  await writeJson(config, {
    schemaVersion: 1,
    projects: [{ remote: "https://example.test/unrelated.git", policy: missingPolicy }],
    collectionPolicy: f.policyFile,
  });
  const available = await check({ repo: f.root, config });
  assert.equal(available.status, "ready");
  assert.equal(available.sync, "not_enabled");
  await writeJson(config, {
    schemaVersion: 1,
    projects: [{ remote, policy: missingPolicy }],
    collectionPolicy: f.policyFile,
  });
  await assert.rejects(check({ repo: f.root, config }), (e) => e.code === "ENOENT");
  assert.equal(f.writes.length, 0);
});

test("a saved URL alone cannot be claimed as a verified source reference", async (t) => {
  const f = await fixture(t);
  const url = "https://example.test/unverified";
  const key = identity("source", url);
  const file = await f.text();

  const source = { kind: "source", url, title: "Uncaptured source" };
  await assert.rejects(
    f.prepare([
      source,
      { ...report(file), references: [{ target: url, key, outcome: "verified" }] },
    ]),
    (e) => e.code === "coverage",
  );
  assert.equal(f.writes.length, 0);
});

test("uncertain creation can be reconciled after semantic input changes without replaying old content", async (t) => {
  const f = await fixture(t);
  const file = await f.text();
  const r = await f.prepare([report(file)]);

  f.lose();
  await assert.rejects(r.apply(), (e) => e.code === "unreachable");
  assert.equal(f.objects.size, 1);
  await f.text(file, "Updated factual work after the interruption.");

  const before = f.writes.length;
  const result = await resume({ policy: f.policyFile, operation: r.planned.operation });

  assert.equal(result.status, "pending");
  assert.equal(f.writes.length, before);
  assert.equal(Object.values(result.results)[0].status, "reconciled");
  const current = await f.prepare([report(file)]);
  assert.equal(current.planned.operations[0].status, "update");
  await assertStatus(current.apply(), "complete");
  assert.equal(f.objects.size, 1);
  assert.equal(
    [...f.objects.values()][0].content.text,
    "Updated factual work after the interruption.",
  );
});

test("recovery never adopts a known reused bookmark from an operation marker", async (t) => {
  const f = await fixture(t);
  const url = "https://example.test/human-owned";

  const b = {
    id: "human-owned",
    title: "Human title",
    note: "Human note",
    content: { type: "link", url },
    tags: [],
  };

  f.objects.set(b.id, b);
  f.p.operations = ["create", "update"];
  await f.savePolicy();
  const r = await f.prepare([{ kind: "source", url, title: "Suggested source" }]);

  const data = await readJson(r.planFile);
  const [{ meta }] = data.items;
  const fence = String.fromCodePoint(96).repeat(3);

  b.note = `## Karakeep knowledge provenance\n${fence}json\n${JSON.stringify(meta, null, 2)}\n${fence}`;
  await assert.rejects(r.apply(), (e) => e.code === "policy");
  const changed = await readJson(r.intentFile);
  changed.items[0].title = "Changed after interruption";
  await writeJson(r.intentFile, changed);

  const before = f.writes.length;
  const result = await resume({ policy: f.policyFile, operation: r.planned.operation });

  assert.deepEqual([result.status, f.writes.length], ["pending", before]);
  const store = await loadStore(f.p);
  assert.equal(store.entries[identity("source", url)].owned, false);
  assert.equal(b.title, "Human title");
});

test("duplicate source save racing with a human preserves all human fields and stays unowned", async (t) => {
  const f = await fixture(t);
  const url = "https://example.test/racing";

  const input = { kind: "source", url, title: "Suggested" };
  const r = await f.prepare([input]);

  const human = {
    id: "human",
    title: "Human",
    note: "Private note",
    archived: true,
    createdAt: "2025-01-01T00:00:00Z",
    modifiedAt: "2025-02-01T00:00:00Z",
    content: { type: "link", url },
    tags: [],
  };

  const before = structuredClone(human);
  f.objects.set(human.id, human);
  await r.apply();
  assert.deepEqual(human, before);
  const storedResult = await loadStore(f.p);
  const stored = storedResult.entries[identity("source", url)];
  assert.equal(stored.owned, false);
  assert.equal(stored.fields, null);
  const count = f.writes.length;
  await f.prepareAndApply([input]);
  assert.equal(f.writes.length, count);
  assert.deepEqual(human, before);
});

const prepareExistingDependents = async (f, items, file) => {
  await f.prepareAndApply(items);
  await f.text(file, "Updated analysis.");
  f.p.listIds = ["list1", "list2"];
  f.p.tags.dossier = ["new-tag"];
  f.p.tags.session = ["new-tag"];
  await f.savePolicy();
};

for (const fault of [
  "changed",
  "missingCapture",
  "contentPageError",
  "contentVersionChange",
  "deleted",
]) {
  for (const existing of [false, true]) {
    test(`fresh source gate blocks dependent ${existing ? "updates and attachments" : "creates"}: ${fault}`, async (t) => {
      const f = await fixture(t);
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

      const dependent = {
        kind: "dossier",
        id: "topic",
        title: "Derived",
        contentFile: file,
        purpose: "Compare",
        inputs: [{ key, contentHash: hash(b.captured) }],
      };

      const reference = {
        ...report(file, "referencing"),
        references: [{ target: url, key, outcome: "verified" }],
      };

      const items = [source, dependent, reference, report(file, "independent")];

      if (existing) {
        await prepareExistingDependents(f, items, file);
      }

      const r = await f.prepare(items);
      const before = f.writes.length;

      const dependentIds = f.objects
        .values()
        .filter(
          (x) =>
            ["Derived", "Work report"].includes(x.title) &&
            splitNote(x.note).meta?.key !== identity("session", "policy", "independent"),
        )
        .map((x) => x.id)
        .toArray();

      if (fault === "changed") {
        b.captured = "Different content.";
      } else if (fault === "deleted") {
        f.objects.delete(b.id);
      } else {
        f.faults[fault] = true;
      }

      const result = await r.apply();
      assert.deepEqual(
        [result.status, result.results[identity("dossier", "policy", "topic")].status],
        ["pending", "needs_agent"],
      );
      assert.equal(
        result.results[identity("session", "policy", "referencing")].status,
        "needs_agent",
      );
      assert.equal(result.results[identity("session", "policy", "independent")].status, "verified");
      const mutations = f.writes.slice(before);
      assert.equal(
        mutations.filter(
          (w) =>
            w.payload.title === "Derived" ||
            splitNote(w.payload.note).meta?.key === identity("session", "policy", "referencing") ||
            dependentIds.some((id) => w.path.split("/").includes(id)),
        ).length,
        0,
      );
      // Prior receipt success must not unblock the next apply/resume pass either.
      const resumed = await resume({ policy: f.policyFile, operation: r.planned.operation });
      assert.equal(resumed.results[identity("dossier", "policy", "topic")].status, "needs_agent");
    });
  }
}

for (const code of [400, 401, 403, 429]) {
  test(`definitive create HTTP ${code} is pending and explicit resume retries once`, async (t) => {
    const f = await fixture(t);
    const file = await f.text();

    await f.prepareAndApply([report(file, "predecessor")]);
    const r = await f.prepare([report(file, "predecessor"), report(file)]);
    f.faults.rejectCreate = code;
    await assert.rejects(r.apply(), (e) => e.code === `http_${code}`);
    const key = identity("session", "policy", "session-one");
    const pending = await status({ policy: f.policyFile });
    assert.equal(pending.status, "pending");
    assert.equal(pending.pending.find((x) => x.key === key).status, "failed");

    const receipt = await readJson(
      path.join(locations(f.p).operations, `${r.planned.operation}.json`),
    );

    assert.deepEqual(receipt.results[key].failure, {
      phase: "create_request",
      code: `http_${code}`,
      outcome: "not_applied",
    });

    const attempts = f.requests.filter(
      (x) => x.method === "POST" && x.path === "/api/v1/bookmarks",
    ).length;

    await r.apply();
    assert.equal(
      f.requests.filter((x) => x.method === "POST" && x.path === "/api/v1/bookmarks").length,
      attempts,
    );
    delete f.faults.rejectCreate;
    await assertStatus(
      resume({ operation: r.planned.operation, policy: f.policyFile }),
      "complete",
    );
    assert.equal(f.objects.size, 2);
    assert.equal(
      f.requests.filter((x) => x.method === "POST" && x.path === "/api/v1/bookmarks").length,
      attempts + 1,
    );
    await assertStatus(status({ policy: f.policyFile }), "ready");
  });
}

test("read-only credentials can be corrected for resume without recreating prior success", async (t) => {
  const f = await fixture(t);
  const file = await f.text();

  const r = await f.prepare([report(file)]);
  const auth = await fs.readFile(f.credentialFile, "utf-8");
  await fs.writeFile(f.credentialFile, auth.replace("test-secret", "read-secret"));
  await assert.rejects(r.apply(), (e) => e.code === "http_403");
  await fs.writeFile(f.credentialFile, auth);
  await assertStatus(resume({ operation: r.planned.operation, policy: f.policyFile }), "complete");
  assert.equal(f.objects.size, 1);
});

test("local create rejection records no dispatch and a corrected policy can use a fresh plan", async (t) => {
  const f = await fixture(t);
  const file = await f.text();

  f.p.operations = ["membership", "tag"];
  await f.savePolicy();
  const r = await f.prepare([report(file)]);
  await assert.rejects(r.apply(), (e) => e.code === "policy");
  const recordResult = await loadStore(f.p);
  const record = recordResult.entries[identity("session", "policy", "session-one")];
  assert.deepEqual(record.failure, {
    phase: "create_preflight",
    code: "policy",
    outcome: "not_applied",
  });
  assert.equal(f.writes.length, 0);
  f.p.operations.push("create");
  await f.savePolicy();
  await assertStatus(f.prepareAndApply([report(file)]), "complete");
});

test("accepted create followed by readback 403 stays uncertain and resumes without POST", async (t) => {
  const f = await fixture(t);
  const file = await f.text();
  const r = await f.prepare([report(file)]);

  f.faults.readback403 = true;
  await assert.rejects(r.apply(), (e) => e.code === "http_403");
  const recordResult = await loadStore(f.p);
  const record = recordResult.entries[identity("session", "policy", "session-one")];
  assert.deepEqual(record.failure, {
    phase: "create_readback",
    code: "http_403",
    outcome: "uncertain",
  });
  assert.equal(f.objects.size, 1);
  delete f.faults.readback403;

  const before = f.requests.filter(
    (x) => x.method === "POST" && x.path === "/api/v1/bookmarks",
  ).length;

  await assertStatus(resume({ operation: r.planned.operation, policy: f.policyFile }), "complete");
  assert.equal(
    f.requests.filter((x) => x.method === "POST" && x.path === "/api/v1/bookmarks").length,
    before,
  );
});

test("unknown transport outcome with empty inventory never authorizes a blind retry", async (t) => {
  const f = await fixture(t);
  const file = await f.text();
  const r = await f.prepare([report(file)]);

  f.faults.dropWithoutCreate = true;
  await assert.rejects(r.apply(), (e) => e.code === "unreachable");
  delete f.faults.dropWithoutCreate;
  const before = f.writes.length;
  await assertStatus(resume({ operation: r.planned.operation, policy: f.policyFile }), "pending");
  assert.equal(f.writes.length, before);
  assert.equal(f.objects.size, 0);
  // Legacy uncertain entries without the new failure evidence remain conservative.
  const store = await loadStore(f.p);
  delete store.entries[identity("session", "policy", "session-one")].failure;
  await writeJson(locations(f.p).store, store);
  await resume({ operation: r.planned.operation, policy: f.policyFile });
  assert.equal(f.writes.length, before);
});

const restoreEnvironment = (prior) => {
  for (const [k, v] of Object.entries(prior)) {
    if (v === undefined) {
      Reflect.deleteProperty(process.env, k);
    } else {
      process.env[k] = v;
    }
  }
};

test("inherited Git selectors cannot mix same-remote checkout identity and bytes", async (t) => {
  const f = await fixture(t);
  const a = path.join(f.root, "a");
  const b = path.join(f.root, "b");
  const remote = path.join(f.root, "remote.git");

  await exec("git", ["init", "--bare", "--initial-branch=main", remote]);
  await exec("git", ["clone", remote, a]);
  const g = (...args) => exec("git", ["-C", a, ...args]);
  await g("config", "user.name", "Fixture");
  await g("config", "user.email", "fixture@example.test");
  await fs.writeFile(path.join(a, "README.md"), "Canonical.");
  await g("add", "README.md");
  await g("commit", "-m", "Initial");
  await g("push", "origin", "main");
  await exec("git", ["clone", remote, b]);
  await g("switch", "-c", "other");
  await fs.writeFile(path.join(a, "README.md"), "Other checkout.");
  await g("commit", "-am", "Other revision");
  await fs.writeFile(path.join(b, "README.md"), "Requested draft.");
  f.p.scope = "project";
  f.p.repo = { id: "example/repo", remote, branch: "main", include: ["README.md"], exclude: [] };
  await f.savePolicy();
  const { policy: p } = await loadPolicy(f.policyFile);
  const expected = await snapshot(b, p);

  const cases = [
    { GIT_DIR: path.join(a, ".git") },
    { GIT_WORK_TREE: a },
    { GIT_COMMON_DIR: path.join(a, ".git") },
    {
      GIT_DIR: path.join(a, ".git"),
      GIT_WORK_TREE: a,
      GIT_INDEX_FILE: path.join(a, ".git/index"),
      GIT_OBJECT_DIRECTORY: path.join(a, ".git/objects"),
      GIT_CONFIG_COUNT: "1",
      GIT_CONFIG_KEY_0: "remote.origin.url",
      GIT_CONFIG_VALUE_0: "/wrong",
    },
  ];

  const { stdout: directHead } = await exec("git", ["-C", b, "rev-parse", "HEAD"], {
    env: { PATH: process.env.PATH },
  });

  await Array.fromAsync(cases, async (env) => {
    const prior = Object.fromEntries(Object.keys(env).map((k) => [k, process.env[k]]));

    try {
      Object.assign(process.env, env);
      assert.deepEqual(await snapshot(b, p), expected);
      const isolatedHead = await git(b, ["rev-parse", "HEAD"]);

      assert.equal(isolatedHead.trim(), directHead.trim());
    } finally {
      restoreEnvironment(prior);
    }
  });
});

for (const proxyMode of ["1", "0"]) {
  test(`configured connection works with NODE_USE_ENV_PROXY=${proxyMode} and checks its account`, async (t) => {
    const prior = process.env.NODE_USE_ENV_PROXY;
    t.after(() => {
      if (prior === undefined) {
        delete process.env.NODE_USE_ENV_PROXY;
      } else {
        process.env.NODE_USE_ENV_PROXY = prior;
      }
    });
    process.env.NODE_USE_ENV_PROXY = proxyMode;
    const runtime = { ...process.env };

    const requested = t.mock.method(globalThis, "fetch", async (url, options) => {
      assert.equal(url, "http://localhost:3000/api/v1/users/me");
      assert.equal(options.method, "GET");
      assert.equal(options.headers.Authorization, "Bearer synthetic-secret");
      assert.equal(options.redirect, "manual");

      return Response.json({ id: "selected-account" });
    });

    const api = new Karakeep({ address: "http://localhost:3000", key: "synthetic-secret" });
    assert.equal(await api.account("selected-account"), "selected-account");
    await assert.rejects(api.account("different-account"), (e) => e.code === "account");
    assert.equal(requested.mock.callCount(), 2);
    assert.deepEqual({ ...process.env }, runtime);
  });
}

test("unsupported API routes remain unsent", async (t) => {
  const requested = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("Invalid routes must not reach the transport");
  });

  const api = new Karakeep({ address: "http://localhost:3000", key: "synthetic-secret" });

  await Promise.all(
    ["/other", "/api/v1/../users/me"].map((route) =>
      assert.rejects(
        api.request(route),
        (e) => e.code === "connection" && e.requestOutcome === "not_sent",
      ),
    ),
  );

  assert.equal(requested.mock.callCount(), 0);
});

for (const proxyMode of [undefined, "0", "1"]) {
  test(`host proxy mode ${proxyMode ?? "unset"} reaches transport without changing environment`, async (t) => {
    const names = ["NODE_USE_ENV_PROXY", "HTTP_PROXY", "HTTPS_PROXY", "NO_PROXY"];
    const prior = Object.fromEntries(names.map((name) => [name, process.env[name]]));

    try {
      if (proxyMode === undefined) {
        delete process.env.NODE_USE_ENV_PROXY;
      } else {
        process.env.NODE_USE_ENV_PROXY = proxyMode;
      }

      process.env.HTTP_PROXY = "http://proxy.example.test:3128";
      process.env.HTTPS_PROXY = "http://proxy.example.test:3128";
      process.env.NO_PROXY = "localhost";
      const before = Object.fromEntries(names.map((name) => [name, process.env[name]]));
      let requests = 0;
      t.mock.method(globalThis, "fetch", async (url, options) => {
        requests += 1;
        assert.equal(url, "http://localhost:3000/api/v1/users/me");
        assert.equal(options.headers.Authorization, "Bearer synthetic-secret");

        return Response.json({ id: "account" });
      });
      const api = new Karakeep({ address: "http://localhost:3000", key: "synthetic-secret" });
      assert.deepEqual(await api.request("/api/v1/users/me"), { id: "account" });
      assert.equal(requests, 1);
      await assert.rejects(api.request("/outside-api"), (error) => error.code === "connection");
      assert.equal(requests, 1);
      assert.deepEqual(Object.fromEntries(names.map((name) => [name, process.env[name]])), before);
    } finally {
      for (const [name, value] of Object.entries(prior)) {
        if (value === undefined) {
          Reflect.deleteProperty(process.env, name);
        } else {
          process.env[name] = value;
        }
      }
    }
  });
}

for (const [code, diagnostic] of [
  ["SELF_SIGNED_CERT_IN_CHAIN", "tls_trust"],
  ["ECONNREFUSED", "connection_refused"],
  ["ENOTFOUND", "dns"],
  ["ETIMEDOUT", "timeout"],
  ["PRIVATE_UNKNOWN_CODE", "transport"],
  ["EPERM", "transport"],
  ["EACCES", "transport"],
]) {
  test(`transport diagnostics classify ${diagnostic} without exposing raw errors`, async (t) => {
    t.mock.method(globalThis, "fetch", async () => {
      throw new TypeError("private endpoint and secret must not leak", {
        cause: new AggregateError(
          [Object.assign(new Error("private certificate text"), { code })],
          "Synthetic transport failure",
        ),
      });
    });
    const api = new Karakeep({ address: "https://localhost", key: "synthetic-secret" });
    await assert.rejects(api.account("account"), (e) => {
      assert.equal(e.code, "unreachable");
      assert.equal(e.diagnostic, diagnostic);
      assert.doesNotMatch(
        JSON.stringify(e) + e.message,
        /private|synthetic-secret|PRIVATE_UNKNOWN_CODE/u,
      );

      return true;
    });
  });
}

test("overall Node deadline reports only the timeout category", async (t) => {
  t.mock.method(globalThis, "fetch", (_url, { signal }) => {
    const { promise, reject } = Promise.withResolvers();
    signal.addEventListener("abort", () => reject(new Error("raw transport message")), {
      once: true,
    });

    return promise;
  });

  const api = new Karakeep(
    { address: "https://localhost", key: "synthetic-secret" },
    { deadlineMs: 5 },
  );

  await assert.rejects(
    api.account("account"),
    (e) => e.code === "unreachable" && e.diagnostic === "timeout",
  );
});

for (const remoteName of ["origin", "upstream"]) {
  test(`failed creates remain pending using the adopted ${remoteName} remote`, async (t) => {
    const f = await fixture(t);
    const repo = path.join(f.root, "repo");
    const remote = path.join(f.root, "remote.git");

    await exec("git", ["init", "--bare", "--initial-branch=main", remote]);
    await exec("git", ["clone", remote, repo]);
    const g = (...args) => exec("git", ["-C", repo, ...args]);
    await g("config", "user.name", "Fixture");
    await g("config", "user.email", "fixture@example.test");
    await fs.writeFile(path.join(repo, "README.md"), "Project knowledge.");
    await g("add", "README.md");
    await g("commit", "-m", "Initial");
    await g("push", "origin", "main");

    if (remoteName !== "origin") {
      await g("remote", "rename", "origin", remoteName);
    }

    f.p.scope = "project";
    f.p.repo = {
      id: "example/repo",
      remote,
      remoteName,
      branch: "main",
      include: ["README.md"],
      exclude: [],
    };
    await f.savePolicy();

    const config = path.join(f.root, "config.json");
    const file = await f.text();

    await writeJson(config, { schemaVersion: 1, projects: [{ remote, policy: f.policyFile }] });
    await f.prepareAndApply([report(file, "predecessor")], { repo });
    await assertStatus(check({ repo, config }), "ready");
    const r = await f.prepare([report(file)], { repo });
    f.faults.rejectCreate = 403;
    await assert.rejects(r.apply(), (e) => e.code === "http_403");
    await assertStatus(check({ repo, config }), "pending");
  });
}

for (const visible of [false, true]) {
  test(`create timeout with ${visible ? "a visible object" : "empty inventory"} never blindly repeats POST`, async (t) => {
    const f = await fixture(t);
    const file = await f.text();
    const r = await f.prepare([report(file)]);

    const originalFetch = globalThis.fetch;

    const intercepted = t.mock.method(globalThis, "fetch", async (url, options) => {
      if (options?.method === "POST" && new URL(url).pathname === "/api/v1/bookmarks") {
        if (visible) {
          const { body } = await originalFetch(url, options);
          await body.cancel();
        }

        throw Object.assign(new Error("synthetic deadline"), { code: "ETIMEDOUT" });
      }

      return originalFetch(url, options);
    });

    await assert.rejects(r.apply(), (e) => e.code === "unreachable" && e.diagnostic === "timeout");
    intercepted.mock.restore();
    const before = f.writes.length;
    const result = await resume({ operation: r.planned.operation, policy: f.policyFile });
    assert.equal(result.status, visible ? "complete" : "pending");
    assert.equal(f.objects.size, visible ? 1 : 0);
    assert.equal(
      f.writes.slice(before).filter((w) => w.method === "POST" && w.path === "/api/v1/bookmarks")
        .length,
      0,
    );
  });
}

test("stored original text is read afresh before an approved aggregate write", async (t) => {
  const f = await fixture(t);
  const file = await f.text();

  await f.prepareAndApply([report(file)]);

  const key = identity("session", "policy", "session-one");
  const [original] = [...f.objects.values()];

  f.p.approvedAggregates = [
    { id: "topic", purpose: "Compare", inputKeys: [key], approval: "Test grant" },
  ];
  await f.savePolicy();

  const r = await f.prepare([
    {
      kind: "dossier",
      id: "topic",
      title: "Derived",
      contentFile: file,
      purpose: "Compare",
      inputs: [{ key, contentHash: hash(original.content.text) }],
    },
    report(file, "independent"),
  ]);

  original.content.text = "Human changed the original after planning.";
  const result = await r.apply();
  assert.equal(result.results[identity("dossier", "policy", "topic")].status, "needs_agent");
  assert.equal(result.results[identity("session", "policy", "independent")].status, "verified");
  assert.equal([...f.objects.values()].filter((b) => b.title === "Derived").length, 0);
});

// Code-reuse records retain the same account lock, reconciliation and receipts.

const codeFixture = async function codeFixture(t) {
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
  f.code = async () => {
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
        source: await captureCodeSource(f.p, selection),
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

  return f;
};

test("code records need an explicit grant; ordinary findings stay proposals", async (t) => {
  const f = await codeFixture(t);
  const item = await f.code();
  delete f.p.codeRecords;
  await f.savePolicy();
  await assert.rejects(f.prepare([item]), (e) => e.code === "code_budget");
  assert.equal(f.writes.length, 0);
});

test("code test evidence reports the first invalid entry in input order", async (t) => {
  const f = await codeFixture(t);
  const item = await f.code();

  const missingReceipt = {
    command: "first",
    outcome: "passed",
    evidenceFile: path.join(f.p.stateRoot, "missing-receipt.json"),
    evidenceHash: "missing",
  };

  const invalidOutcome = { command: "second", outcome: "unknown" };

  item.codeRecord.tests = [missingReceipt, invalidOutcome];
  await assert.rejects(normalizeCodeRecord(item, f.p, { entries: {} }), { code: "ENOENT" });

  item.codeRecord.tests = [invalidOutcome, missingReceipt];
  await assert.rejects(normalizeCodeRecord(item, f.p, { entries: {} }), { code: "code_tests" });
});

test("code record identity survives commits and preserves manual notes without repeat writes", async (t) => {
  const f = await codeFixture(t);
  await assertStatus(f.prepareAndApply([await f.code()]), "complete");
  const before = f.writes.length;
  const [item] = [...f.objects.values()];
  item.note = `Manual context\n${item.note}\nHuman follow-up`;
  await assertStatus(f.prepareAndApply([await f.code()]), "complete");
  assert.equal(f.writes.length, before);
  await fs.writeFile(path.join(f.repo, "retry.js"), "export function retry() {\n  return 2;\n}\n");
  const draft = await f.code();
  assert.equal(draft.codeRecord.source.sourceMode, "local-draft");
  assert.equal(draft.codeRecord.source.revision, null);
  await f.prepareAndApply([draft]);
  assert.equal(f.objects.size, 1);
  assert.match(item.note, /^Manual context\n/u);
  assert.match(item.note, /Human follow-up$/u);
  await exec("git", ["-C", f.repo, "add", "retry.js"]);
  await exec("git", [
    "-C",
    f.repo,
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=fixture@example.invalid",
    "commit",
    "-qm",
    "update fixture",
  ]);
  await f.prepareAndApply([await f.code()]);
  assert.equal(f.objects.size, 1);
  assert.equal(splitNote(item.note).meta.source.sourceMode, "commit");
});

test("code source drift between plan and apply prevents writes", async (t) => {
  const f = await codeFixture(t);
  const planned = await f.prepare([await f.code()]);
  await fs.appendFile(path.join(f.repo, "retry.js"), "// changed\n");
  await assert.rejects(planned.apply(), (e) => e.code === "needs_replan");
  assert.equal(f.writes.length, 0);
});

test("deleted code is retired and cannot remain source-qualified", async (t) => {
  const f = await codeFixture(t);
  await f.prepareAndApply([await f.code()]);
  await fs.unlink(path.join(f.repo, "retry.js"));
  const retired = await f.code();
  await assert.rejects(f.prepare([retired]), (e) => e.code === "code_record");
  retired.codeRecord.status = "candidate";
  await f.prepareAndApply([retired]);
  assert.equal(f.objects.size, 1);
  const [b] = [...f.objects.values()];
  assert.equal(splitNote(b.note).meta.lifecycle, "retired");
  assert.match(b.content.text, /QUELLE ENTFERNT/u);
});

test("symlink, secret, line and forged practical validation inputs are rejected", async (t) => {
  const f = await codeFixture(t);
  const item = await f.code();
  item.codeRecord.status = "practically-validated";
  await assert.rejects(f.prepare([item]), (e) => e.code === "code_tests");
  const { selection } = item.codeRecord;
  await assert.rejects(
    captureCodeSource(f.p, { ...selection, endLine: 900 }),
    (e) => e.code === "code_lines",
  );
  await fs.symlink(path.join(f.repo, "retry.js"), path.join(f.repo, "link.js"));
  await assert.rejects(
    captureCodeSource(f.p, { ...selection, file: "link.js" }),
    (e) => e.code === "invalid_path",
  );
  await assert.rejects(
    captureCodeSource(f.p, { ...selection, file: "secret.js" }),
    (e) => e.code === "code_scope",
  );
  await assert.rejects(
    captureCodeSource(f.p, { ...selection, file: "../retry.js" }),
    (e) => e.code === "code_scope",
  );
  assert.equal(f.writes.length, 0);
});

test("batch grant bounds and managed text conflicts fail closed", async (t) => {
  const f = await codeFixture(t);
  const item = await f.code();
  await assert.rejects(f.prepare([item, item, item, item]), (e) => e.code === "code_budget");
  await f.prepareAndApply([item]);
  [...f.objects.values()][0].content.text = "Human edited the managed body";
  const next = await f.prepare([item]);
  const data = await readJson(next.planFile);
  assert.equal(data.operations[0].status, "conflict");
  const before = f.writes.length;
  await assertStatus(next.apply(), "pending");
  assert.equal(f.writes.length, before);
});

test("excluded code roots retire owned records without reading revoked source", async (t) => {
  const f = await codeFixture(t);
  await f.prepareAndApply([await f.code()]);
  const [original] = [...f.objects.values()];
  await writeJson(f.p.codeRecords.registryFile, {
    schemaVersion: 1,
    projects: [{ id: "repo-one", name: "fixture", path: f.repo, status: "excluded" }],
  });
  const item = await f.code();
  assert.equal(item.codeRecord.source.lifecycle, "retired");
  assert.equal(item.codeRecord.source.fileHash, null);
  item.codeRecord.status = "candidate";
  await f.prepareAndApply([item]);
  assert.equal(f.objects.size, 1);
  assert.match(original.content.text, /QUELLE ENTFERNT/u);
});

test("a shortened source invalidates old lines instead of preserving a qualified record", async (t) => {
  const f = await codeFixture(t);
  await f.prepareAndApply([await f.code()]);
  await fs.writeFile(path.join(f.repo, "retry.js"), "// removed symbol\n");
  const item = await f.code();
  assert.equal(item.codeRecord.source.lifecycle, "stale");
  assert.equal(item.codeRecord.source.startLine, null);
  item.codeRecord.status = "candidate";
  await f.prepareAndApply([item]);
  assert.match([...f.objects.values()][0].content.text, /ZEILENBEZUG UNGEKLÄRT/u);
});

test("code provenance strips remote credentials and captures branch/license evidence", async (t) => {
  assert.equal(
    sanitizeCodeRemote("https://user:secret@example.invalid/org/repo.git?token=secret#secret"),
    "https://example.invalid/org/repo.git",
  );
  assert.equal(
    sanitizeCodeRemote("git@example.invalid:org/repo.git"),
    "ssh://example.invalid/org/repo.git",
  );

  for (const unsafe of [
    "file:///private/repo",
    "/private/repo",
    "ext::credential-helper",
    "C:\\private\\repo",
    "bad value",
  ]) {
    assert.equal(sanitizeCodeRemote(unsafe), null);
  }

  const f = await codeFixture(t);
  await exec("git", [
    "-C",
    f.repo,
    "remote",
    "add",
    "origin",
    "https://user:secret@example.invalid/org/repo.git?token=secret",
  ]);
  await fs.writeFile(path.join(f.repo, "LICENSE"), "Synthetic license evidence\n");
  const item = await f.code();
  assert.equal(item.codeRecord.source.remote, "https://example.invalid/org/repo.git");
  assert.ok(item.codeRecord.source.branch);
  assert.deepEqual(item.codeRecord.source.licenseEvidence, [
    { file: "LICENSE", sha256: hash(Buffer.from("Synthetic license evidence\n")) },
  ]);
  const rendered = await normalizeCodeRecord(item, f.p, { entries: {} });
  assert.equal(rendered.reviewState, "needs-review");
  assert.doesNotMatch(rendered.text, /secret/u);
  const oldSource = item.codeRecord.source;
  await exec("git", ["-C", f.repo, "checkout", "-qb", "new-branch"]);
  await assert.rejects(
    normalizeCodeRecord(item, f.p, { entries: {} }),
    (e) => e.code === "needs_replan",
  );

  const {
    codeRecord: { source: newSource },
  } = await f.code();

  assert.notDeepEqual(newSource, oldSource);
});

test("review conventions separate unknown license, changed assessment, rename and retirement", async (t) => {
  const f = await codeFixture(t);
  const original = await f.code();
  const { text } = await normalizeCodeRecord(original, f.p, { entries: {} });
  assert.match(text, /Lizenzbeleg: unknown/u);
  await f.prepareAndApply([original]);
  const [remote] = [...f.objects.values()];
  remote.note = `Human approval of original source only\n${remote.note}`;
  await fs.rename(path.join(f.repo, "retry.js"), path.join(f.repo, "renamed.js"));
  const retired = await f.code();
  retired.codeRecord.status = "candidate";
  await f.prepareAndApply([retired]);
  assert.match(remote.content.text, /Review-Konvention: retired/u);
  assert.match(remote.note, /^Human approval of original source only/u);
  const rebound = structuredClone(original);
  rebound.codeRecord.selection.file = "renamed.js";
  rebound.codeRecord.source = await captureCodeSource(f.p, rebound.codeRecord.selection);
  await f.prepareAndApply([rebound]);
  assert.deepEqual([f.objects.size, /Review-Konvention: draft/u.test(remote.content.text)], [1, true]);
  await t.test("assessment hash must match the current source", async () => {
    rebound.codeRecord.assessmentSourceHash = "a".repeat(64);
    await assert.rejects(
      normalizeCodeRecord(rebound, f.p, { entries: {} }),
      (e) => e.code === "code_record",
    );
    rebound.codeRecord.status = "candidate";
    const { reviewState } = await normalizeCodeRecord(rebound, f.p, { entries: {} });
    assert.equal(reviewState, "stale");
  });
});

test("collection status keeps the code grant separate from project readiness", async (t) => {
  const f = await codeFixture(t);
  const before = f.requests.length;
  const project = await check({ repo: f.repo, config: path.join(f.root, "missing.json") });
  const { stdout } = await exec(process.execPath, [helper, "status", "--policy", f.policyFile]);
  const local = JSON.parse(stdout);
  assert.equal(project.status, "needs_setup");
  assert.deepEqual(local.codeRecords, { supported: true, granted: true, writerAuthorized: true });
  assert.equal(local.accountReadChecked, false);
  assert.equal(f.requests.length, before);
  const online = await status({ policy: f.policyFile, online: true });
  assert.equal(online.accountReadChecked, true);
  assert.deepEqual(online.codeRecords, local.codeRecords);
  delete f.p.codeRecords;
  await f.savePolicy();
  const { codeRecords } = await status({ policy: f.policyFile });

  assert.deepEqual(codeRecords, {
    supported: true,
    granted: false,
    writerAuthorized: false,
  });
  assert.equal(f.writes.length, 0);
});

greppyTest(
  "Greppy maintenance uses the adopted account writer and converges without model calls",
  async (t) => {
    const f = await codeFixture(t);
    const item = await f.code();
    const { source, ...record } = item.codeRecord;
    const configFile = path.join(f.root, "workspace.json");
    const componentsFile = path.join(f.root, "components.json");
    const adapter = recordsAdapter;

    const knowledgeRoot =
      process.env.GREPPY_TEST_KNOWLEDGE_ROOT ??
      fileURLToPath(
        new URL("../../skills/engineering-workflows/karakeep-knowledge", import.meta.url),
      );

    await writeJson(componentsFile, {
      components: [
        { ...record, id: item.id, title: item.title, assessedSourceHash: source.fileHash },
      ],
    });
    await writeJson(configFile, {
      knowledgeRoot,
      codePolicy: f.policyFile,
      componentsFile,
      stateRoot: path.join(f.root, "workspace-state"),
      agent: { enabled: true },
      codexExecutable: path.join(f.root, "no-model-executable"),
    });

    const run = async () => {
      const { stdout } = await exec(process.execPath, [
        adapter,
        "--config",
        configFile,
        "--no-agent",
      ]);

      return JSON.parse(stdout);
    };

    const first = await run();
    assert.deepEqual([first.status, first.changed], ["complete", 1]);
    const [bookmark] = f.objects.values();
    assert.equal(splitNote(bookmark.note).meta.kind, "code-record");
    assert.deepEqual([...f.members.get(bookmark.id)], ["list1"]);
    bookmark.note = `Manual follow-up\n${bookmark.note}`;
    const writes = f.writes.length;

    const second = await run();
    assert.equal(second.status, "complete");
    assert.equal(second.unchanged, 1);
    assert.equal(f.objects.size, 1);
    assert.equal(f.writes.length, writes);
    assert.match(bookmark.note, /^Manual follow-up\n/u);
  },
);

greppyTest(
  "Greppy rejects incompatible owners and missing grants before state or model work",
  async (t) => {
    const f = await codeFixture(t);
    delete f.p.codeRecords;
    await f.savePolicy();
    const stateRoot = path.join(f.root, "greppy-state");
    const componentsFile = path.join(f.root, "components.json");
    const adapter = recordsAdapter;
    const knowledgeRoot = path.dirname(path.dirname(helper));
    const incompatible = path.join(f.root, "incompatible");
    const modules = path.join(incompatible, "scripts/knowledge");
    await fs.mkdir(modules, { recursive: true });

    await Promise.all(
      ["state", "reconcile", "code-records"].map((name) =>
        fs.writeFile(path.join(modules, `${name}.mjs`), "export const unsupported = true;"),
      ),
    );

    await Promise.all(
      [
        [incompatible, "owner_incompatible"],
        [knowledgeRoot, "missing_grant"],
      ].map(async ([root, code]) => {
        const configFile = path.join(f.root, `${code}.json`);

        await writeJson(configFile, {
          knowledgeRoot: root,
          codePolicy: f.policyFile,
          componentsFile,
          stateRoot,
          agent: { enabled: true },
        });
        await assert.rejects(
          exec(process.execPath, [adapter, "--config", configFile]),
          (error) => JSON.parse(error.stderr).code === code,
        );
        await Promise.all([
          assert.rejects(fs.stat(stateRoot), { code: "ENOENT" }),
          assert.rejects(fs.stat(componentsFile), { code: "ENOENT" }),
        ]);
      }),
    );
    assert.equal(f.requests.length, 0);
  },
);

test("Code-record deadline is checked after the final asynchronous preflight", async (t) => {
  const { createRequire, syncBuiltinESMExports } = await import("node:module");
  const writableFs = createRequire(import.meta.url)("node:fs/promises");
  const f = await codeFixture(t);
  f.p.codeRecords.maxSeconds = 1;
  await f.savePolicy();
  const prepared = await f.prepare([await f.code()]);
  const originalRead = writableFs.readFile;
  const originalClock = Date.now;
  let checks = 0;
  Date.now = () => originalClock() + (checks >= 2 ? 2000 : 0);
  writableFs.readFile = async (...args) => {
    if (
      args[0] === path.join(f.repo, "retry.js") &&
      new Error("Inspect fixture call stack").stack.includes("verifyCodeRecord")
    ) {
      checks += 1;
    }

    return originalRead(...args);
  };

  syncBuiltinESMExports();

  try {
    await assert.rejects(prepared.apply(), (e) => e.code === "code_budget");
    assert.equal(checks, 2);
    assert.equal(f.writes.length, 0);
    assert.equal(f.objects.size, 0);
  } finally {
    writableFs.readFile = originalRead;
    Date.now = originalClock;
    syncBuiltinESMExports();
  }
});

greppyTest(
  "Greppy gates the assessor and consumes an invalid event once without blocking maintenance",
  async (t) => {
    const f = await codeFixture(t);

    const {
      codeRecord: { source, ...record },
    } = await f.code();

    const configFile = path.join(f.root, "workspace.json");
    const stateRoot = path.join(f.root, "greppy-state");
    const componentsFile = path.join(f.root, "components.json");
    const checkpoint = path.join(stateRoot, "agent-checkpoints.json");
    const starts = path.join(f.root, "runner-starts.jsonl");
    const inherited = path.join(f.root, "inherited-mcp");
    const runner = path.join(f.root, "fixture-codex");
    const adapter = recordsAdapter;
    await fs.mkdir(path.join(f.repo, ".codex"));
    await fs.writeFile(
      path.join(f.repo, ".codex/config.toml"),
      "[mcp_servers.fixture]\ncommand = 'never-start'\n",
    );
    await fs.mkdir(path.join(stateRoot, "queue"), { recursive: true, mode: 0o700 });
    const event = { repoId: "repo-one", at: new Date().toISOString() };
    await writeJson(path.join(stateRoot, "queue/repo-one.json"), event);
    await writeJson(componentsFile, {
      components: [
        { ...record, id: "retry", title: "Bounded retry", assessedSourceHash: source.fileHash },
      ],
    });
    await fs.writeFile(
      runner,
      `#!${process.execPath}
const fs = require("node:fs");
const args = process.argv.slice(2);
if (args.includes("--help")) {
  console.log("--ignore-user-config --skip-git-repo-check");
} else if (args[0] === "mcp") {
  const unsafe = fs.existsSync(${JSON.stringify(inherited)}) || fs.existsSync(".codex");
  console.log(JSON.stringify(unsafe ? [{enabled: true}] : []));
} else {
  const old = JSON.parse(fs.readFileSync(${JSON.stringify(checkpoint)},"utf8"));
  fs.appendFileSync(${JSON.stringify(starts)}, JSON.stringify({args, cwd:process.cwd(), before:old["repo-one"]}) + "\\n");
  fs.writeFileSync(args[args.indexOf("--output-last-message")+1], JSON.stringify({
    candidates: [{file:"notes.md",symbol:"invalid",startLine:1,endLine:1}],
  }));
}
`,
      { mode: 0o700 },
    );
    await writeGreppyFixtureConfig({ configFile, policyFile: f.policyFile, componentsFile, stateRoot, runner, knowledgeRoot: path.dirname(path.dirname(helper)) });

    const run = async () => {
      const { stdout } = await exec(process.execPath, [adapter, "--config", configFile]);

      return JSON.parse(stdout);
    };

    await fs.writeFile(inherited, "present");
    const blocked = await run();
    assert.equal(blocked.agent.reason, "assessment_isolation_unverified");
    assert.equal(blocked.changed, 1);
    await assert.rejects(fs.stat(starts), { code: "ENOENT" });
    await assert.rejects(fs.stat(checkpoint), { code: "ENOENT" });
    await fs.unlink(inherited);
    const attempt = await run();
    assert.equal(attempt.agent.status, "needs_agent");
    assert.equal(attempt.agent.reason, "code_scope");
    assert.equal(attempt.unchanged, 1);

    const readStarts = async () => {
      const content = await fs.readFile(starts, "utf-8");

      return content.trim();
    };

    const assertStartCount = async (count) => {
      const content = await readStarts();

      assert.equal(content.split("\n").length, count);
    };

    const { args, cwd, before } = JSON.parse(await readStarts());
    assert.equal(before.eventAt, event.at);
    assert.equal(before.status, "needs_agent");
    assert.ok(cwd.startsWith(stateRoot + path.sep));

    for (const arg of [
      "--ignore-user-config",
      "--skip-git-repo-check",
      "read-only",
      'approval_policy="never"',
      "features.apps=false",
      "features.plugins=false",
      "features.hooks=false",
    ]) {
      assert.ok(args.includes(arg), arg);
    }

    const { unchanged } = await run();
    assert.equal(unchanged, 1);
    await assertStartCount(1);

    const {
      "repo-one": { reason },
    } = await readJson(checkpoint);

    assert.equal(reason, "code_scope");
    assert.equal(args[args.indexOf("--model") + 1], "adopted-fixture-model");
    await writeJson(path.join(stateRoot, "queue/repo-one.json"), {
      ...event,
      at: new Date(Date.parse(event.at) + 1000).toISOString(),
    });
    const { agent: unchangedAgent } = await run();
    assert.equal(unchangedAgent, undefined);
    await assertStartCount(1);
    const past = await readJson(checkpoint);
    past["repo-one"].at = new Date(Date.now() - 3_601_000).toISOString();
    await writeJson(checkpoint, past);
    const { agent } = await run();
    assert.equal(agent.status, "needs_agent");
    await assertStartCount(2);
  },
);
