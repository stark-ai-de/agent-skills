import path from "node:path";
import { KnowledgeError, requireThat } from "./knowledge-input.mjs";
import { writeJson } from "./state.mjs";
import { verifyCodeRecord } from "./code-records.mjs";
import { delta, fields, projectMembership, section, splitNote } from "./managed-provenance.mjs";
import { sourceEvidence } from "./source-evidence.mjs";
import { boundDependencies, verifyDependency } from "./apply-dependencies.mjs";
import {
  pendingRecovery,
  recoveredOwnership,
  recoveryMatches,
  validateRemoteState,
} from "./apply-recovery.mjs";

const sourceReadFailure = function sourceReadFailure(item, operation, { record, error }, context) {
  if (item.kind !== "source") {
    throw error;
  }

  const { receipt, store, policy, data } = context;

  const evidence = {
    status: "pending",
    reason: error instanceof KnowledgeError ? error.code : "transport",
  };

  receipt.results[item.key] = { status: "needs_agent", evidence };
  store.entries[item.key] = {
    ...record,
    id: record?.id ?? operation.id,
    kind: item.kind,
    project: policy.repo?.id ?? null,
    evidence,
    operation: data.operation,
  };

  return { current: null, failed: true };
};

export const loadCurrent = async function loadCurrent(item, operation, record, context) {
  try {
    const id = record?.id || operation.id;
    const current = id ? await context.api.get(id) : null;

    return { current, failed: false };
  } catch (error) {
    return sourceReadFailure(item, operation, { record, error }, context);
  }
};

const requireWrite = function requireWrite(p, kind) {
  requireThat(
    p.writeEnabled && p.operations.includes(kind),
    "policy",
    "This write is outside the standing policy.",
  );
  requireThat(
    p.connection.scopes.includes("bookmarks:readwrite"),
    "capability",
    "The policy has no qualified bookmark write capability.",
  );
};

const verifyDependencies = async function verifyDependencies(item, op, context) {
  const dependencies = boundDependencies(item, op);

  for (const dependency of dependencies) {
    await verifyDependency(dependency, context);
  }
};

export const applyItem = async function applyItem(item, context) {
  const {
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
  } = context;

  const op = data.operations.find((x) => x.key === item.key);
  requireThat(op, "plan", "Missing planned operation.");

  if (["proposal", "conflict", "needs_agent"].includes(op.status)) {
    receipt.results[item.key] = { status: op.status, reason: op.reason };

    return;
  }

  const record = store.entries[item.key];

  const checkDeadline = () =>
    requireThat(
      Date.now() < codeDeadline,
      "code_budget",
      "Code-record run reached its time bound; resume remaining work.",
    );

  const checkDependencies = async () => {
    checkDeadline();
    await verifyCodeRecord(item, p);
    await verifyDependencies(item, op, { data, inspection, store, api, freshSources });
    checkDeadline();
  };

  try {
    await checkDependencies();
  } catch (error) {
    receipt.results[item.key] = {
      status: "needs_agent",
      reason: error instanceof KnowledgeError ? error.code : "source_dependency",
    };
    store.entries[item.key] = {
      ...record,
      kind: item.kind,
      project: p.repo?.id ?? null,
      needsReplan: true,
      operation: data.operation,
    };

    return;
  }

  const loaded = await loadCurrent(item, op, record, {
    api,
    receipt,
    store,
    policy: p,
    data,
  });

  if (loaded.failed) {
    return;
  }

  let { current } = loaded;

  const pending = pendingRecovery(record, data.operation, resuming);

  if (pending) {
    receipt.results[item.key] = pending;

    return;
  }

  if (record?.uncertain && !current) {
    const inventory = await api.inventory();
    const matches = recoveryMatches(inventory, item, data.operation);

    if (matches.length !== 1) {
      receipt.results[item.key] = {
        status: "uncertain",
        reason: "Creation outcome cannot yet be uniquely reconciled.",
      };

      return;
    }

    current = await api.get(matches[0].id);
  }

  const previous = record;
  validateRemoteState(item, op, record, { current, receipt });

  let attempt = "create";

  if (current) {
    attempt = record?.owned ? "update" : "reuse";
  }

  receipt.results[item.key] = { status: "attempting", id: current?.id ?? null };
  store.entries[item.key] = {
    ...record,
    kind: item.kind,
    ...projectMembership(record, p),
    uncertain: true,
    failure: null,
    attempt,
    operation: data.operation,
  };
  await saveStore(p, store);
  await writeJson(receiptFile, receipt);

  let owned = Boolean(record?.owned);
  let phase = current ? "reconcile_readback" : "create_preflight";

  try {
    if (!current) {
      requireWrite(p, "create");
      await checkDependencies();

      const payload =
        item.kind === "source"
          ? {
              type: "link",
              source: "import",
              url: item.url,
              title: item.title,
              note: section(item.meta),
            }
          : {
              type: "text",
              title: item.title,
              text: item.text,
              note: section(item.meta),
              ...(item.sourceUrl && { sourceUrl: item.sourceUrl }),
            };

      phase = "create_request";
      const created = await api.create(payload);
      phase = "create_readback";
      requireThat(created?.id, "api", "Create response omitted its bookmark identity.");
      current = created;
      owned = !created.alreadyExists;
      // Preserve the accepted identity even when the following read fails.
      store.entries[item.key] = { ...store.entries[item.key], id: created.id, owned };
      await saveStore(p, store);
      current = await api.get(created.id);

      if (owned) {
        requireThat(
          splitNote(current.note).meta?.creationOperation === data.operation,
          "conflict",
          "Created bookmark ownership could not be read back.",
        );
      }
    } else if (record?.uncertain && !record?.fields) {
      owned = recoveredOwnership(record, item, data.operation, () => splitNote(current.note).meta);
    } else if (owned) {
      const d = delta(item, current, record);

      if (Object.keys(d.patch).length) {
        phase = "update_preflight";
        requireWrite(p, "update");
        await checkDependencies();
        phase = "update_request";
        await api.update(current.id, d.patch);
        current = await api.get(current.id);
      }
    }

    if (owned) {
      const f = fields(current);
      requireThat(
        f.title === item.title &&
          (item.kind === "source" || f.text === item.text) &&
          f.section === section(item.meta),
        "readback",
        "Stored managed fields differ from the plan.",
      );
    }

    phase = "attachments";
    await api.attach(
      current.id,
      p.listIds,
      p.tags[item.kind] ?? [],
      p.operations,
      checkDependencies,
    );
    phase = "source_read";

    const evidence = await sourceEvidence(api, item, current, path.dirname(data.inspectionFile));

    if (evidence?.status === "verified") {
      freshSources.set(item.key, evidence.contentHash);
    }

    const contentHash = evidence?.status === "verified" ? evidence.contentHash : item.contentHash;

    store.entries[item.key] = {
      id: current.id,
      owned,
      kind: item.kind,
      ...projectMembership(previous, p),
      fields: owned ? fields(current) : null,
      meta: item.meta,
      fingerprint: item.fingerprint,
      contentHash,
      inputs: item.inputs,
      evidence,
      uncertain: false,
      operation: data.operation,
    };
    receipt.results[item.key] = {
      status: evidence && evidence.status !== "verified" ? "needs_agent" : "verified",
      id: current.id,
      action: op.status,
      evidence,
    };
    await saveStore(p, store);
    await writeJson(receiptFile, receipt);
  } catch (error) {
    const code = error instanceof KnowledgeError ? error.code : "transport";

    const notApplied =
      phase === "create_preflight" ||
      (phase === "create_request" &&
        (error.requestOutcome === "not_sent" ||
          ["http_400", "http_401", "http_403", "http_429"].includes(code)));

    const failure = { phase, code, outcome: notApplied ? "not_applied" : "uncertain" };
    receipt.results[item.key] = {
      status: notApplied ? "failed" : "uncertain",
      id: current?.id ?? null,
      reason: code,
      failure,
    };
    store.entries[item.key] = { ...store.entries[item.key], uncertain: !notApplied, failure };

    if (current) {
      store.entries[item.key] = {
        ...store.entries[item.key],
        id: current.id,
        owned,
        fields: previous?.fields ?? null,
      };
    }

    await saveStore(p, store);
    await writeJson(receiptFile, receipt);

    if (item.kind !== "source" || phase !== "source_read") {
      throw error;
    }
    // Source read/capture failures block dependents, but not independent work.
  }
};
