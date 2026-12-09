import { readBookmarkInventory } from "./bookmark-reads.mjs";
import { attach } from "./bookmark-memberships.mjs";
import { KnowledgeError, requireThat } from "./knowledge-input.mjs";
import { writeJson } from "./state.mjs";
import { verifyCodeRecord } from "./code-records.mjs";
import { delta, fields, projectMembership, section, splitNote } from "./managed-provenance.mjs";
import { saveAppliedItem, saveApplyFailure } from "./apply-receipt.mjs";
import { verifyDependencies } from "./apply-dependencies.mjs";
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

const existingAttempt = (record) => (record?.owned ? "update" : "reuse");

const recoverCurrentItem = async (item, record, current, { data, resuming, receipt, api }) => {
  const pending = pendingRecovery(record, data.operation, resuming);

  if (pending) {
    receipt.results[item.key] = pending;

    return { current, blocked: true };
  }

  if (record?.uncertain && !current) {
    const inventory = await readBookmarkInventory(api);
    const matches = recoveryMatches(inventory, item, data.operation);

    if (matches.length !== 1) {
      receipt.results[item.key] = {
        status: "uncertain",
        reason: "Creation outcome cannot yet be uniquely reconciled.",
      };

      return { current, blocked: true };
    }

    return { current: await api.get(matches[0].id), blocked: false };
  }

  return { current, blocked: false };
};

const createBookmark = async (item, state, { policy: p, api, data, store, saveStore }, checkDependencies) => {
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

  state.phase = "create_request";
  const created = await api.create(payload);
  state.phase = "create_readback";
  requireThat(created?.id, "api", "Create response omitted its bookmark identity.");
  state.current = created;
  state.owned = !created.alreadyExists;
  // Preserve the accepted identity even when the following read fails.
  store.entries[item.key] = { ...store.entries[item.key], id: created.id, owned: state.owned };
  await saveStore(p, store);
  state.current = await api.get(created.id);

  if (state.owned) {
    requireThat(
      splitNote(state.current.note).meta?.creationOperation === data.operation,
      "conflict",
      "Created bookmark ownership could not be read back.",
    );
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

  const recovered = await recoverCurrentItem(item, record, loaded.current, context);

  if (recovered.blocked) {
    return;
  }

  const { current } = recovered;
  const previous = record;
  validateRemoteState(item, op, record, { current, receipt });

  const attempt = current ? existingAttempt(record) : "create";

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

  const state = {
    current,
    owned: Boolean(record?.owned),
    phase: current ? "reconcile_readback" : "create_preflight",
  };

  try {
    if (!state.current) {
      await createBookmark(item, state, context, checkDependencies);
    } else if (record?.uncertain && !record?.fields) {
      state.owned = recoveredOwnership(record, item, data.operation, () => splitNote(state.current.note).meta);
    } else if (state.owned) {
      const d = delta(item, state.current, record);

      if (Object.keys(d.patch).length) {
        state.phase = "update_preflight";
        requireWrite(p, "update");
        await checkDependencies();
        state.phase = "update_request";
        await api.update(state.current.id, d.patch);
        state.current = await api.get(state.current.id);
      }
    }

    if (state.owned) {
      const f = fields(state.current);
      requireThat(
        f.title === item.title &&
          (item.kind === "source" || f.text === item.text) &&
          f.section === section(item.meta),
        "readback",
        "Stored managed fields differ from the plan.",
      );
    }

    state.phase = "attachments";
    await attach(
      api,
      state.current.id,
      {
        listIds: p.listIds,
        tags: p.tags[item.kind] ?? [],
        operations: p.operations,
      },
      checkDependencies,
    );
    state.phase = "source_read";

    await saveAppliedItem(item, { current: state.current, owned: state.owned, previous, op }, context);
  } catch (error) {
    await saveApplyFailure(item, { error, ...state, previous }, context);

    if (item.kind !== "source" || state.phase !== "source_read") {
      throw error;
    }
    // Source read/capture failures block dependents, but not independent work.
  }
};
