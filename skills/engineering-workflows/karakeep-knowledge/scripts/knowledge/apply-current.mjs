import { readBookmarkInventory } from "./bookmark-reads.mjs";
import { applyBookmarkMutation } from "./apply-mutation.mjs";
import { KnowledgeError, requireThat } from "./knowledge-input.mjs";
import { verifyCodeRecord } from "./code-records.mjs";
import { recordAttempt } from "./apply-receipt.mjs";
import { verifyDependencies } from "./apply-dependencies.mjs";
import {
  pendingRecovery,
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

const dependenciesFor = (item, op, { codeDeadline, policy: p, data, inspection, store, api, freshSources }) => {
  const checkDeadline = () =>
    requireThat(
      Date.now() < codeDeadline,
      "code_budget",
      "Code-record run reached its time bound; resume remaining work.",
    );

  return async () => {
    checkDeadline();
    await verifyCodeRecord(item, p);
    await verifyDependencies(item, op, { data, inspection, store, api, freshSources });
    checkDeadline();
  };
};

const verifyBeforeRead = async (item, record, { receipt, store, policy: p, data }, checkDependencies) => {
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

    return false;
  }

  return true;
};

export const applyItem = async function applyItem(item, context) {
  const {
    data,
    store,
    api,
    policy: p,
    receipt,
  } = context;

  const op = data.operations.find((x) => x.key === item.key);
  requireThat(op, "plan", "Missing planned operation.");

  if (["proposal", "conflict", "needs_agent"].includes(op.status)) {
    receipt.results[item.key] = { status: op.status, reason: op.reason };

    return;
  }

  const record = store.entries[item.key];

  const checkDependencies = dependenciesFor(item, op, context);

  if (!(await verifyBeforeRead(item, record, context, checkDependencies))) {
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

  const { current, blocked } = await recoverCurrentItem(item, record, loaded.current, context);

  if (blocked) {
    return;
  }

  validateRemoteState(item, op, record, { current, receipt });

  await recordAttempt(item, current, record, context);

  const state = {
    current,
    owned: Boolean(record?.owned),
    phase: current ? "reconcile_readback" : "create_preflight",
  };

  await applyBookmarkMutation(item, state, { previous: record, op, checkDependencies }, context);
};
