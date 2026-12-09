import path from "node:path";
import { requireThat } from "./knowledge-input.mjs";
import { eligible } from "./git.mjs";

const visit = function visit(key, seen, { items, store }) {
  requireThat(!seen.has(key), "lineage", "Aggregate lineage contains a cycle.");
  const next = items.find((item) => item.key === key) || store.entries[key];

  if (!next?.inputs?.length) {
    return;
  }

  const more = new Set(seen);
  more.add(key);

  for (const input of next.inputs) {
    visit(input.key, more, { items, store });
  }
};

const originalFor = function originalFor(key, { items, store, inspection }) {
  return (
    items.find((item) => item.key === key) ||
    store.entries[key] ||
    inspection.source.documents.find((document) => document.key === key)
  );
};

const validateDocumentReference = function validateDocumentReference(ref, item, original, policy) {
  const target = path.posix.normalize(
    path.posix.join(path.posix.dirname(item.meta.source.path), ref.target.split("#")[0]),
  );

  requireThat(
    eligible(policy, target) && target === (original.path || original.meta?.source?.path),
    "coverage",
    "Relative reference is outside the adopted document scope.",
  );
};

const validateReference = function validateReference(ref, item, original, { policy, url }) {
  requireThat(original, "coverage", "A verified reference has no inspected source.");

  if (/^https?:/u.test(ref.target)) {
    requireThat(
      url(ref.target) === (original.url || original.meta?.source?.url),
      "coverage",
      "Reference URL does not match its source identity.",
    );
  } else if (item.kind === "document") {
    validateDocumentReference(ref, item, original, policy);
  }
};

const validateInput = function validateInput(input, original) {
  requireThat(
    original &&
      original.contentHash === input.contentHash &&
      !["finding", "overview", "dossier", "dataset", "code-record"].includes(original.kind),
    "lineage",
    "Aggregate input must match an original inspected source, not another aggregate or mirror.",
  );
};

export const validateIntentLineage = function validateIntentLineage(context) {
  for (const item of context.items) {
    visit(item.key, new Set(), context);

    for (const ref of item.references.filter((reference) => reference.outcome === "verified")) {
      validateReference(ref, item, originalFor(ref.key, context), context);
    }

    for (const input of item.inputs) {
      validateInput(input, originalFor(input.key, context));
    }
  }
};
