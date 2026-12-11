import { delta } from "./managed-provenance.mjs";
import { sourceEvidence } from "./source-evidence.mjs";

const currentSource = async function currentSource(item, record, { api, inventory, url }) {
  let current = record?.id ? await api.get(record.id) : null;

  if (!current && item.url) {
    const matches = inventory.filter(
      (bookmark) => bookmark.content?.type === "link" && url(bookmark.content.url) === item.url,
    );

    if (matches.length > 1) {
      return { conflict: true };
    }

    if (matches[0]) {
      current = await api.get(matches[0].id);
    }
  }

  return { current };
};

const existingOperation = async function existingOperation(item, current, record, { api, runDir }) {
  try {
    const evidence = await sourceEvidence(api, item, current, runDir);

    if (record?.owned) {
      const change = delta(item, current, record);

      return {
        key: item.key,
        status: Object.keys(change.patch).length ? "update" : "unchanged",
        id: current.id,
        before: change.before,
        evidence,
      };
    }

    return { key: item.key, status: "reuse", id: current.id, before: null, evidence };
  } catch (error) {
    if (error.code !== "conflict") {
      throw error;
    }

    return { key: item.key, status: "conflict", reason: error.message };
  }
};

export const planItem = async function planItem(item, context) {
  const record = context.store.entries[item.key];

  if (item.proposal) {
    return {
      key: item.key,
      status: "proposal",
      reason: "A new independent artifact requires adoption.",
    };
  }

  if (record?.uncertain) {
    return {
      key: item.key,
      status: "conflict",
      reason: "Resume the outstanding uncertain operation first.",
    };
  }

  const { current, conflict } = await currentSource(item, record, context);

  if (conflict) {
    return {
      key: item.key,
      status: "conflict",
      reason: "Multiple equivalent source objects require reconciliation.",
    };
  }

  if (!current) {
    return { key: item.key, status: "create", before: null };
  }

  return existingOperation(item, current, record, context);
};
