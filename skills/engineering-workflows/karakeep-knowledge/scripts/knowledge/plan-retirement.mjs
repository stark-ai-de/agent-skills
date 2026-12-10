import { hash } from "./content-identity.mjs";
import { eligible } from "./git.mjs";
import { delta } from "./managed-provenance.mjs";

const eligibleRecord = function eligibleRecord(key, record, { policy, items }) {
  return (
    record.kind === "document" &&
    record.project === policy.repo.id &&
    record.owned &&
    !items.some((item) => item.key === key) &&
    eligible(policy, record.meta.source.path)
  );
};

const retirementStatus = function retirementStatus(record, inspection) {
  const canonical = inspection.source.documents.find(
    (document) => document.channel === "canonical" && document.path === record.meta.source.path,
  );

  const gone = record.meta.channel === "canonical" && !canonical;

  const superseded =
    record.meta.channel === "draft" && canonical?.contentHash === record.contentHash;

  if (!gone && !superseded) {
    return null;
  }

  const status = gone ? "retired" : "superseded";

  return record.meta.lifecycle === status ? null : status;
};

export const retirementItem = function retirementItem(key, record, context) {
  if (!eligibleRecord(key, record, context)) {
    return null;
  }

  const lifecycle = retirementStatus(record, context.inspection);

  if (!lifecycle) {
    return null;
  }

  const item = {
    key,
    kind: "document",
    title: record.fields.title,
    text: record.fields.text,
    url: null,
    meta: { ...record.meta, lifecycle, asOf: context.inspection.createdAt },
    contentHash: record.contentHash,
    inputs: [],
    references: record.meta.references,
    proposal: false,
  };

  item.fingerprint = hash(item.meta);

  return item;
};

export const planRetirement = async function planRetirement(item, record, api) {
  try {
    const current = await api.get(record.id);
    const change = delta(item, current, record);

    return {
      key: item.key,
      status: item.meta.lifecycle,
      id: record.id,
      before: change.before,
    };
  } catch (error) {
    if (error.code !== "conflict") {
      throw error;
    }

    return { key: item.key, status: "conflict", reason: error.message };
  }
};

export const appendRetirements = async ({
  policy: p,
  inspection,
  store,
  items,
  operations,
  api,
}) => {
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
};
