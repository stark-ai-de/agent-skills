import { sourceEvidence } from "./source-evidence.mjs";
import { fields, projectMembership } from "./managed-provenance.mjs";
import path from "node:path";
import { now } from "./content-identity.mjs";
import { readJson, writeJson } from "./state.mjs";
import { KnowledgeError, requireThat } from "./knowledge-input.mjs";

export const loadReceipt = async function loadReceipt({
  receiptFile,
  expectPlan,
  data,
  grant,
  planFile,
}) {
  try {
    const receipt = await readJson(receiptFile);
    requireThat(
      receipt.planHash === expectPlan,
      "plan",
      "Operation identity already has another plan.",
    );

    return receipt;
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }

    const receipt = {
      schemaVersion: 1,
      operation: data.operation,
      policyFile: grant.file,
      planFile: path.resolve(planFile),
      planHash: expectPlan,
      startedAt: now(),
      results: {},
      status: "pending",
    };

    await writeJson(receiptFile, receipt);

    return receipt;
  }
};

export const saveAppliedItem = async (
  item,
  { current, owned, previous, op },
  { api, data, freshSources, policy: p, receipt, receiptFile, saveStore, store },
) => {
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
};

const classifyApplyFailure = (phase, error) => {
  const code = error instanceof KnowledgeError ? error.code : "transport";

  const notApplied =
    phase === "create_preflight" ||
    (phase === "create_request" &&
      (error.requestOutcome === "not_sent" ||
        ["http_400", "http_401", "http_403", "http_429"].includes(code)));

  return { code, notApplied };
};

export const saveApplyFailure = async (
  item,
  { error, phase, current, owned, previous },
  { policy: p, receipt, store, saveStore, receiptFile },
) => {
  const { code, notApplied } = classifyApplyFailure(phase, error);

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
};

export const recordAttempt = async (
  item,
  current,
  record,
  { policy: p, receipt, store, data, saveStore, receiptFile },
) => {
  const existingAction = record?.owned ? "update" : "reuse";
  const attempt = current ? existingAction : "create";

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
};

export const completeApplyReceipt = async ({
  receipt,
  store,
  policy: p,
  inspection,
  data,
  receiptFile,
  saveStore,
}) => {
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
};
