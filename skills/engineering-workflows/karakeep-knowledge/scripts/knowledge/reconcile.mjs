import { unadoptedStatus } from "./collection-status.mjs";
import { readBookmarkInventory } from "./bookmark-reads.mjs";
import { validateLists } from "./bookmark-memberships.mjs";
import path from "node:path";
import os from "node:os";
import { randomUUID } from "node:crypto";
import { hash, now } from "./content-identity.mjs";
import { object, string, requireThat, KnowledgeError, inside } from "./knowledge-input.mjs";
import { readPrivate, readJson, writeJson } from "./state.mjs";
import { loadPolicy, defaultConfig } from "./collection-policy.mjs";
import { loadStore, locations, lock } from "./collection-store.mjs";
import { snapshot, localFingerprints, git } from "./git.mjs";
import { validateSnapshot } from "./snapshot-validation.mjs";
import { connect } from "./karakeep.mjs";
import { normalizeItem } from "./intent-item.mjs";
import { preparePlanDependencies } from "./plan-dependencies.mjs";
import { applyOrder } from "./apply-dependencies.mjs";
import { planItem } from "./plan-item.mjs";
import { planRetirement, retirementItem } from "./plan-retirement.mjs";
import { readReviewedPlan, validateApplyPlan } from "./apply-plan-validation.mjs";
import { loadReceipt } from "./apply-receipt.mjs";
import { applyItem } from "./apply-current.mjs";
import { reconcileUncertain } from "./apply-recovery.mjs";
import { validateIntentLineage } from "./intent-lineage.mjs";

const url = function url(value) {
  let u;

  try {
    u = new URL(value);
  } catch {
    throw new KnowledgeError("url", "Invalid source URL.");
  }

  requireThat(
    ["http:", "https:"].includes(u.protocol) && !u.username && !u.password,
    "url",
    "Use an HTTP(S) source without embedded credentials.",
  );

  return u.href;
};

export const inspect = async function inspect({ repo, policy: policyFile, out, offline = false }) {
  const grant = await loadPolicy(policyFile);
  const p = grant.policy;

  inside(p.stateRoot, out);
  requireThat(
    p.scope === "collection" ? !repo : Boolean(repo),
    "repository",
    "Project inspection requires its repository; collection inspection omits it.",
  );
  const store = await loadStore(p);
  const source = await snapshot(repo, p, { offline, checkpoint: store.checkpoints[p.id] });

  let inventory = [];
  let lists = [];

  let accountVerified = false;

  if (!offline) {
    const api = await connect(p);
    inventory = await readBookmarkInventory(api);
    await validateLists(api, p.listIds);
    lists = p.listIds;
    accountVerified = true;
  }

  const data = {
    schemaVersion: 1,
    id: randomUUID(),
    createdAt: now(),
    policyDigest: grant.digest,
    source,
    inventory,
    lists,
    accountVerified,
  };

  await writeJson(out, data);

  return {
    status: offline ? "unverified" : "inspected",
    inspection: out,
    inspectionId: data.id,
    documents: source.documents.map(({ text, ...d }) => d),
    bookmarks: inventory.length,
  };
};

const normalizedItems = async function normalizedItems({
  inspection,
  intent,
  policy: p,
  store,
  operation,
  runDir,
}) {
  object(
    intent,
    ["schemaVersion", "inspectionId", "items", "exclusions"],
    ["schemaVersion", "inspectionId", "items"],
  );
  requireThat(
    intent.schemaVersion === 1 &&
      intent.inspectionId === inspection.id &&
      Array.isArray(intent.items),
    "intent",
    "Intent does not match inspection.",
  );

  if (intent.items.some((x) => x.kind === "code-record")) {
    requireThat(
      p.codeRecords && intent.items.length <= p.codeRecords.maxItems,
      "code_budget",
      "Code batch exceeds its adopted item bound.",
    );
  }

  const context = { inspection, policy: p, store, operation, runDir, url };
  const items = await Array.fromAsync(intent.items, (input) => normalizeItem(input, context));

  requireThat(
    new Set(items.map((x) => x.key)).size === items.length,
    "intent",
    "Duplicate logical items in one intent.",
  );

  validateIntentLineage({ items, store, inspection, policy: p, url });

  return items;
};

export const plan = async function plan({
  inspection: inspectionFile,
  intent: intentFile,
  policy: policyFile,
  out,
}) {
  const grant = await loadPolicy(policyFile);
  const p = grant.policy;

  for (const file of [inspectionFile, intentFile, out]) {
    inside(p.stateRoot, file);
  }

  const inspection = await readJson(inspectionFile);
  const intent = await readJson(intentFile);
  const runDir = path.dirname(inspectionFile);

  requireThat(
    inspection.schemaVersion === 1 &&
      inspection.policyDigest === grant.digest &&
      inspection.accountVerified,
    "needs_replan",
    "Inspection is unverified or its policy changed.",
  );
  await validateSnapshot(inspection.source, p);

  const store = await loadStore(p);
  const api = await connect(p);
  const inventory = await readBookmarkInventory(api);
  const operation = randomUUID();

  const items = await normalizedItems({ inspection, intent, policy: p, store, operation, runDir });
  const planContext = { store, api, inventory, url, runDir };
  const operations = await Array.fromAsync(items, (item) => planItem(item, planContext));

  // A partial selection does not retire other selected knowledge. Only verified disappearance does.
  if (p.scope === "project" && inspection.source.verified) {
    const retirements = await Array.fromAsync(Object.entries(store.entries), ([key, record]) => {
      const item = retirementItem(key, record, { policy: p, items, inspection });

      if (!item) {
        return null;
      }

      items.push(item);

      return planRetirement(item, record, api);
    });

    operations.push(...retirements.filter(Boolean));
  }

  preparePlanDependencies({ items, store, operations, inspection });

  const data = {
    schemaVersion: 1,
    operation,
    createdAt: now(),
    policyDigest: grant.digest,
    inspectionFile: path.resolve(inspectionFile),
    inspectionHash: hash(inspection),
    intentFile: path.resolve(intentFile),
    intentHash: hash(intent),
    items,
    operations,
  };

  await writeJson(out, data);

  return {
    status: "planned",
    plan: out,
    planHash: hash(await readPrivate(out)),
    operation,
    operations,
  };
};

const saveStore = async function saveStore(p, store) {
  await writeJson(locations(p).store, store);
};

export const apply = async function apply({
  plan: planFile,
  policy: policyFile,
  expectPlan,
  recoverLock = false,
  resuming = false,
}) {
  const grant = await loadPolicy(policyFile);
  const p = grant.policy;

  inside(p.stateRoot, planFile);
  requireThat(p.writeEnabled, "policy", "Collection writes are disabled by the policy.");
  const { data, inspection, intent } = await readReviewedPlan(planFile, expectPlan, grant);
  await validateSnapshot(inspection.source, p);
  const release = await lock(p, recoverLock);

  const loc = locations(p);
  const receiptFile = path.join(loc.operations, `${data.operation}.json`);

  let receipt;

  try {
    const store = await loadStore(p);
    const api = await connect(p);

    await validateLists(api, p.listIds);

    const normalized = await normalizedItems({
      inspection,
      intent,
      policy: p,
      store,
      operation: data.operation,
      runDir: path.dirname(data.inspectionFile),
    });

    validateApplyPlan(data, normalized, { store, inspection, policy: p });

    receipt = await loadReceipt({ receiptFile, expectPlan, data, grant, planFile });

    receipt.status = "pending";
    const freshSources = new Map();
    const codeDeadline = p.codeRecords ? Date.now() + p.codeRecords.maxSeconds * 1000 : Infinity;

    for (const item of [...data.items].toSorted((a, b) => applyOrder(a) - applyOrder(b))) {
      await applyItem(item, {
        data,
        inspection,
        store,
        api,
        freshSources,
        policy: p,
        receipt,
        receiptFile,
        resuming,
        codeDeadline,
        saveStore,
      });
    }

    const complete = Object.values(receipt.results).every(
      (r) => r.status === "verified" || r.status === "proposal",
    );

    receipt.status = complete ? "complete" : "pending";
    receipt.updatedAt = now();

    if (complete) {
      store.checkpoints[p.id] = {
        revision: inspection.source.canonical,
        local: inspection.source.local,
        completedAt: now(),
        operation: data.operation,
      };
    }

    await saveStore(p, store);
    await writeJson(receiptFile, receipt);

    return { status: receipt.status, operation: data.operation, results: receipt.results };
  } finally {
    await release();
  }
};

export const resume = async function resume({
  operation,
  policy: policyFile,
  recoverLock = false,
}) {
  const { policy: p, digest } = await loadPolicy(policyFile);
  requireThat(/^[a-f0-9-]{36}$/u.test(operation), "operation", "Invalid operation identifier.");
  const receiptFile = path.join(locations(p).operations, `${operation}.json`);
  const r = await readJson(receiptFile);

  try {
    return await apply({
      plan: r.planFile,
      policy: policyFile,
      expectPlan: r.planHash,
      recoverLock,
      resuming: true,
    });
  } catch (error) {
    if (error.code !== "needs_replan") {
      throw error;
    }
    // Reconcile an uncertain outcome without replaying stale content or memberships.
    // This establishes identity for a fresh plan even if local/remote sources advanced.

    const raw = await readPrivate(inside(p.stateRoot, r.planFile));
    const data = JSON.parse(raw);

    requireThat(
      hash(raw) === r.planHash && data.policyDigest === digest && data.operation === operation,
      "needs_replan",
      "Recovery plan or policy changed.",
    );
    const release = await lock(p, recoverLock);

    try {
      const store = await loadStore(p);
      const api = await connect(p);

      await reconcileUncertain(data.items, { store, api, receipt: r, operation, policy: p });

      r.status = "needs_replan";
      r.updatedAt = now();
      await saveStore(p, store);
      await writeJson(receiptFile, r);

      return {
        status: "pending",
        operation,
        reason:
          "Inputs changed. Uncertain outcomes were inspected without remote writes; inspect and plan current inputs.",
        results: r.results,
      };
    } finally {
      await release();
    }
  }
};

export const check = async function check({ repo, config = defaultConfig() }) {
  let descriptor;

  try {
    descriptor = object(
      await readJson(config),
      ["schemaVersion", "projects", "collectionPolicy"],
      ["schemaVersion", "projects"],
    );
  } catch (error) {
    if (error.code === "ENOENT") {
      return {
        status: "needs_setup",
        connection: "not_configured",
        sync: "not_enabled",
        reason: "Global knowledge configuration is missing.",
      };
    }

    throw error;
  }

  requireThat(
    descriptor.schemaVersion === 1 && Array.isArray(descriptor.projects),
    "config",
    "Unsupported installation descriptor.",
  );
  const rootResult = await git(repo, ["rev-parse", "--show-toplevel"]);
  const root = rootResult.trim();
  const remoteNames = await git(root, ["remote"]);

  // Policies accept these names; other remotes cannot be selected by a policy.
  const selectableRemotes = remoteNames.trim().split("\n").filter((name) =>
    /^[a-zA-Z0-9_-]+$/u.test(name)
  );

  const remoteEntries = await Promise.all(selectableRemotes.map(async (name) => {
    const remoteUrl = await git(root, ["remote", "get-url", name]);

    return [name, remoteUrl.trim()];
  }));

  const remotes = new Map(remoteEntries);
  const remoteUrls = new Set(remotes.values());
  const candidates = [];

  for (const entry of descriptor.projects) {
    object(entry, ["remote", "policy"]);
    string(entry.remote);
    string(entry.policy);
    // Unrelated stale policies must not block collection reads in this repository.
    // A matching missing/invalid policy remains an error, never a silent opt-out.

    if (!remoteUrls.has(entry.remote)) {
      continue;
    }

    const { policy: project } = await loadPolicy(entry.policy);
    requireThat(
      project.scope === "project" && project.repo.remote === entry.remote,
      "config",
      "Project descriptor and policy source identity differ.",
    );
    const remote = remotes.get(project.repo.remoteName);

    if (entry.remote === remote) {
      candidates.push({ ...entry, loadedPolicy: project });
    }
  }

  requireThat(candidates.length <= 1, "config", "Multiple project policies match the repository.");

  if (!candidates.length) {
    return unadoptedStatus(descriptor.collectionPolicy);
  }

  const policyFile = candidates[0].policy;
  const p = candidates[0].loadedPolicy;

  const current = await localFingerprints(root, p);
  const store = await loadStore(p);
  const checkpoint = store.checkpoints[p.id];

  try {
    await connect(p);
  } catch (error) {
    return error.code === "unreachable"
      ? {
          status: "unreachable",
          connection: "unreachable",
          sync: "unverified",
          reason: error.message,
          policy: policyFile,
          ...(error.diagnostic && { diagnostic: error.diagnostic }),
        }
      : {
          status: "conflict",
          connection: "conflict",
          sync: "unverified",
          reason: error.code,
          policy: policyFile,
        };
  }

  const pending = Object.values(store.entries).some(
    (r) =>
      (r.project === p.repo.id || r.projects?.includes(p.repo.id)) &&
      (r.uncertain ||
        r.failure ||
        r.needsReplan ||
        (r.evidence && r.evidence.status !== "verified")),
  );

  const sync =
    pending || !checkpoint || hash(current) !== hash(checkpoint.local) ? "pending" : "ready";

  return {
    status: sync,
    connection: "ready",
    sync,
    policy: policyFile,
    writer: os.hostname() === p.writerHost,
    reason: "Local readiness only; canonical freshness is verified by inspect.",
  };
};
