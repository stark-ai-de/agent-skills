import { hash } from "./content-identity.mjs";
import { object, requireThat, string } from "./knowledge-input.mjs";
import { normalizeMaterial } from "./intent-material.mjs";
import { validateCapture, validateInputs, validateReferences } from "./intent-validation.mjs";

const validateItem = function validateItem(input, policy) {
  object(
    input,
    [
      "kind",
      "id",
      "documentKey",
      "title",
      "contentFile",
      "url",
      "references",
      "inputs",
      "purpose",
      "capture",
      "coverage",
      "sourceUrl",
      "codeRecord",
    ],
    ["kind", "title"],
  );
  requireThat(
    policy.kinds.includes(input.kind),
    "policy",
    "Content kind is outside the adopted policy.",
  );
  string(input.title);
  requireThat(input.title.length <= 1000, "intent", "Bookmark title is too long.");
};

const isProposal = function isProposal(input, inputs, policy) {
  if (!["finding", "overview", "dossier", "dataset"].includes(input.kind)) {
    return false;
  }

  string(input.purpose);
  requireThat(inputs.length > 0, "lineage", "Derived content needs original source versions.");

  const approval = policy.approvedAggregates.find(
    (entry) =>
      entry.id === input.id &&
      entry.purpose === input.purpose &&
      inputs.every((value) => entry.inputKeys.includes(value.key)),
  );

  return input.kind !== "overview" && !approval;
};

const itemContentHash = function itemContentHash(input, text, previous) {
  return input.kind === "source"
    ? (input.capture?.contentHash ?? previous?.contentHash ?? null)
    : hash(text);
};

const itemMeta = function itemMeta(stable, fingerprint, previous, context) {
  return {
    ...stable,
    asOf: previous?.fingerprint === fingerprint ? previous.meta.asOf : context.inspection.createdAt,
    creationOperation: previous?.meta?.creationOperation ?? context.operation,
  };
};

const buildMetadata = function buildMetadata(input, material, details, context) {
  const { key, source, channel, owner, text } = material;
  const { inputs, references } = details;
  const previous = context.store.entries[key];
  const contentHash = itemContentHash(input, text, previous);

  const stable = {
    schemaVersion: 1,
    key,
    kind: input.kind,
    owner,
    source: source ? { ...source, text: undefined } : null,
    channel,
    contentHash,
    inputs,
    purpose: input.purpose ?? null,
    references,
    lifecycle: input.kind === "code-record" ? source.lifecycle : "current",
  };

  const fingerprint = hash(stable);
  const meta = itemMeta(stable, fingerprint, previous, context);

  return { meta, fingerprint, contentHash };
};

const buildItem = function buildItem(input, material, details, context) {
  const { key, source, text } = material;
  const { inputs, references, proposal } = details;
  const { meta, fingerprint, contentHash } = buildMetadata(input, material, details, context);

  return {
    key,
    kind: input.kind,
    title: input.title,
    text,
    url: source?.url ?? null,
    meta,
    fingerprint,
    contentHash,
    inputs,
    references,
    capture: input.capture ?? null,
    proposal,
    sourceUrl: input.sourceUrl ? context.url(input.sourceUrl) : null,
  };
};

export const normalizeItem = async function normalizeItem(input, context) {
  validateItem(input, context.policy);
  const material = await normalizeMaterial(input, context);
  const references = input.references ?? [];
  validateReferences(references);
  const inputs = input.inputs ?? [];
  validateInputs(inputs);
  const proposal = isProposal(input, inputs, context.policy);
  validateCapture(input.capture);

  return buildItem(input, material, { inputs, references, proposal }, context);
};
