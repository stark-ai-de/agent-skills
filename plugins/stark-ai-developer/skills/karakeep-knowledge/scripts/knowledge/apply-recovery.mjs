import { readBookmarkInventory } from "./bookmark-reads.mjs";
import { inOrder } from "./in-order.mjs";
import { hash } from "./content-identity.mjs";
import { KnowledgeError, requireThat } from "./knowledge-input.mjs";
import { fields, projectMembership, section, splitNote } from "./managed-provenance.mjs";

export const pendingRecovery = function pendingRecovery(record, operation, resuming) {
  if (resuming) {
    return null;
  }

  if (record?.failure?.outcome === "not_applied" && record.operation === operation) {
    return {
      status: "failed",
      failure: record.failure,
      reason: "Use explicit resume or inspect and plan again after correcting the cause.",
    };
  }

  if (record?.uncertain) {
    return { status: "uncertain", reason: "Use resume for the outstanding operation." };
  }

  return null;
};

export const recoveryMatches = function recoveryMatches(inventory, item, operation) {
  return inventory.filter((candidate) => {
    if (item.url && candidate.content?.url === item.url) {
      return true;
    }

    const marker = splitNote(candidate.note).meta;

    return marker?.key === item.key && marker.creationOperation === operation;
  });
};

const validateRemoteOwnership = function validateRemoteOwnership(operation, record, current) {
  const { owned, uncertain } = record ?? {};

  if (current && !owned && operation.status !== "reuse" && !uncertain) {
    throw new KnowledgeError("conflict", "New ownership cannot be inferred from metadata alone.");
  }

  if (!current && operation.status !== "create") {
    throw new KnowledgeError("conflict", "The planned object no longer exists.");
  }
};

export const validateRemoteState = function validateRemoteState(item, operation, record, context) {
  const { current, receipt } = context;
  validateRemoteOwnership(operation, record, current);

  if (
    current &&
    operation.before &&
    !record?.uncertain &&
    receipt.results[item.key]?.status !== "verified"
  ) {
    requireThat(
      hash(fields(current)) === hash(operation.before),
      "needs_replan",
      "Remote managed fields changed after planning.",
    );
  }
};

export const recoveredOwnership = function recoveredOwnership(record, item, operation, readMarker) {
  if (record.owned) {
    return true;
  }

  if (record.id || record.attempt !== "create") {
    return false;
  }

  const marker = readMarker();

  return marker?.key === item.key && marker?.creationOperation === operation;
};

const recoveryCurrent = async function recoveryCurrent(item, previous, context) {
  const { api, operation } = context;

  if (previous.id) {
    try {
      return await api.get(previous.id);
    } catch (error) {
      if (error.code !== "http_404") {
        throw error;
      }

      return;
    }
  }

  context.inventory ??= await readBookmarkInventory(api);

  const matches = context.inventory.filter((bookmark) =>
    item.url
      ? bookmark.content?.url === item.url
      : splitNote(bookmark.note).meta?.key === item.key &&
        splitNote(bookmark.note).meta?.creationOperation === operation,
  );

  return matches.length === 1 ? api.get(matches[0].id) : undefined;
};

const recordReconciliation = function recordReconciliation(item, previous, current, context) {
  const { store, receipt, operation, policy } = context;

  const observed = fields(current);
  const desired = { title: item.title, text: item.text, section: section(item.meta) };

  const comparedFields =
    item.kind === "source" ? ["title", "section"] : ["title", "section", "text"];

  const matchesDesired = comparedFields.every((field) => observed[field] === desired[field]);

  const marker = splitNote(current.note).meta;

  const owned = recoveredOwnership(previous, item, operation, () => marker);

  if (owned && !matchesDesired) {
    const unchanged = previous.fields && hash(observed) === hash(previous.fields);

    if (unchanged) {
      store.entries[item.key] = { ...previous, uncertain: false, needsReplan: true };
    }

    const [status, reason] = unchanged
      ? ["reconciled", "Previous managed state verified; inspect and plan current inputs."]
      : ["conflict", "Remote managed fields differ; preserve them for explicit resolution."];

    receipt.results[item.key] = { status, id: current.id, reason };

    return;
  }

  store.entries[item.key] = {
    ...previous,
    id: current.id,
    owned,
    kind: item.kind,
    ...projectMembership(previous, policy),
    fields: owned ? observed : null,
    meta: item.meta,
    fingerprint: item.fingerprint,
    contentHash: item.contentHash,
    inputs: item.inputs,
    uncertain: false,
    needsReplan: true,
    operation,
  };
  receipt.results[item.key] = {
    status: "reconciled",
    id: current.id,
    reason: "Object identity verified; fresh plan must check source content and memberships.",
  };
};

export const reconcileUncertain = (items, context) =>
  inOrder(items, async (item) => {
    const previous = context.store.entries[item.key];

    if (!previous?.uncertain || previous.operation !== context.operation) {
      return;
    }

    const current = await recoveryCurrent(item, previous, context);

    if (!current) {
      context.receipt.results[item.key] = {
        status: "uncertain",
        reason: "Creation outcome remains ambiguous; no replay was attempted.",
      };

      return;
    }

    recordReconciliation(item, previous, current, context);
  });
