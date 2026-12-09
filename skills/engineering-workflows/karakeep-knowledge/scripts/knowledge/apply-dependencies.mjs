import { readBookmarkContent } from "./bookmark-reads.mjs";
import { inOrder } from "./in-order.mjs";
import { hash } from "./content-identity.mjs";
import { requireThat } from "./knowledge-input.mjs";

export const applyOrder = function applyOrder(item) {
  if (item.kind === "source") {
    return 0;
  }

  return item.inputs.length ? 2 : 1;
};

export const boundDependencies = function boundDependencies(item, operation) {
  const refs = item.references.filter((reference) => reference.outcome === "verified");
  // Old plans bind input hashes directly; unbound verified references need a new plan.
  const dependencies = operation.dependencies ?? (refs.length ? null : item.inputs);
  requireThat(
    dependencies &&
      dependencies.length === item.inputs.length + refs.length &&
      item.inputs.every((input) =>
        dependencies.some(
          (entry) => entry.key === input.key && entry.contentHash === input.contentHash,
        ),
      ) &&
      refs.every((ref) =>
        dependencies.some(
          (entry) => entry.key === ref.key && /^[a-f0-9]{64}$/u.test(entry.contentHash),
        ),
      ),
    "source_dependency",
    "Replan to bind every verified reference and original input version.",
  );

  return dependencies;
};

const sourceContentHash = async function sourceContentHash(
  dependency,
  { store, api, freshSources },
) {
  requireThat(
    freshSources.get(dependency.key) === dependency.contentHash,
    "source_dependency",
    "Source lacks verified evidence from this apply pass.",
  );
  // Recheck before each dependent mutation, including membership and tag writes.
  const capture = await readBookmarkContent(api, store.entries[dependency.key].id);

  return capture.available ? capture.contentHash : undefined;
};

const storedContentHash = async function storedContentHash(dependency, { store, api }) {
  const record = store.entries[dependency.key];
  requireThat(
    record?.id && !record.uncertain && !record.failure && !record.needsReplan,
    "source_dependency",
    "Original input is unavailable or unresolved.",
  );
  const current = await api.get(record.id);

  return current.content?.type === "text" ? hash(current.content.text) : undefined;
};

export const verifyDependency = async function verifyDependency(dependency, context) {
  const { data, inspection, store } = context;

  const original =
    data.items.find((item) => item.key === dependency.key) || store.entries[dependency.key];

  const document = inspection.source.documents.find((item) => item.key === dependency.key);
  let contentHash;

  // Use the validated snapshot rather than a mirrored copy.
  if (document) {
    ({ contentHash } = document);
  } else if (original?.kind === "source") {
    contentHash = await sourceContentHash(dependency, context);
  } else {
    contentHash = await storedContentHash(dependency, context);
  }

  requireThat(
    contentHash === dependency.contentHash,
    "source_dependency",
    "Original input no longer matches its planned complete-content hash.",
  );
};

export const verifyDependencies = (item, operation, context) =>
  inOrder(boundDependencies(item, operation), (dependency) =>
    verifyDependency(dependency, context),
  );
