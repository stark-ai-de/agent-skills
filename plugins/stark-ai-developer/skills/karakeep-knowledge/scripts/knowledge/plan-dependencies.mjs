import { KnowledgeError, requireThat } from "./knowledge-input.mjs";

const validateReferences = function validateReferences(item, { items, store, operations }) {
  for (const ref of item.references.filter((reference) => reference.outcome === "verified")) {
    const source = items.find((entry) => entry.key === ref.key) || store.entries[ref.key];

    if (source?.kind === "source") {
      requireThat(
        operations.find((operation) => operation.key === ref.key)?.evidence?.status === "verified",
        "coverage",
        "Verified web references require a source item with freshly assessed full content in this plan.",
      );
    }
  }
};

const validateInputs = function validateInputs(item, { items, store }) {
  for (const input of item.inputs) {
    if (
      store.entries[input.key]?.kind === "source" &&
      !items.some((entry) => entry.key === input.key)
    ) {
      throw new KnowledgeError(
        "lineage",
        "Include each web source in the intent so current complete content can be verified.",
      );
    }
  }
};

const validateSourceReferences = function validateSourceReferences(context) {
  for (const item of context.items) {
    validateReferences(item, context);
    validateInputs(item, context);
  }
};

const markUnavailable = function markUnavailable({ items, operations }) {
  for (const item of items.filter((entry) => entry.inputs.length)) {
    const unavailable = item.inputs.some(
      (input) =>
        (operations.find((operation) => operation.key === input.key)?.evidence?.status &&
          operations.find((operation) => operation.key === input.key).evidence.status !==
            "verified") ||
        (items.find((entry) => entry.key === input.key)?.kind === "source" &&
          !operations.find((operation) => operation.key === input.key)?.evidence),
    );

    if (unavailable) {
      const operation = operations.find((entry) => entry.key === item.key);

      if (operation.status !== "proposal") {
        operation.status = "needs_agent";
        operation.reason = "Original sources need capture or content assessment.";
      }
    }
  }
};

const bindDependencies = function bindDependencies({ items, store, inspection, operations }) {
  for (const item of items) {
    const dependencies = [...item.inputs];

    for (const ref of item.references.filter((reference) => reference.outcome === "verified")) {
      const original =
        items.find((entry) => entry.key === ref.key) ||
        store.entries[ref.key] ||
        inspection.source.documents.find((entry) => entry.key === ref.key);

      requireThat(
        original?.contentHash,
        "coverage",
        "Verified reference needs a bound source hash.",
      );
      dependencies.push({ key: ref.key, contentHash: original.contentHash });
    }

    operations.find((operation) => operation.key === item.key).dependencies = dependencies;
  }
};

export const preparePlanDependencies = function preparePlanDependencies(context) {
  validateSourceReferences(context);
  markUnavailable(context);
  bindDependencies(context);
};
