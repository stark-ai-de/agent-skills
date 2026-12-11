import path from "node:path";
import { identity } from "./content-identity.mjs";
import { inside, object, requireThat, string } from "./knowledge-input.mjs";
import { readPrivate } from "./state.mjs";
import { normalizeCodeRecord } from "./code-records.mjs";

const inspectedDocument = function inspectedDocument(input, { inspection, policy }) {
  requireThat(
    policy.scope === "project",
    "policy",
    "Collection policy cannot authorize repository documents.",
  );
  const document = inspection.source.documents.find((entry) => entry.key === input.documentKey);

  requireThat(document, "source", "Document was not captured by this inspection.");
  requireThat(
    !input.contentFile && !input.url,
    "source",
    "Document bytes must come from the inspected snapshot.",
  );
  object(input.coverage, ["contentHash", "allDirectReferencesReviewed"]);
  requireThat(
    input.coverage.contentHash === document.contentHash &&
      input.coverage.allDirectReferencesReviewed === true &&
      Array.isArray(input.references),
    "coverage",
    "Document must be read and its direct references enumerated.",
  );

  return document;
};

const derivedKey = function derivedKey(input, policy) {
  return input.kind === "overview"
    ? identity("overview", policy.repo?.id || policy.id)
    : identity(input.kind, policy.scope === "project" ? policy.repo.id : policy.id, input.id);
};

const derivedMaterial = async function derivedMaterial(input, { policy, runDir }) {
  string(
    input.id || (input.kind === "overview" && policy.scope === "project" ? policy.repo.id : ""),
  );
  const key = derivedKey(input, policy);

  requireThat(
    input.kind !== "overview" || policy.scope === "project",
    "policy",
    "A project overview requires a project policy.",
  );
  const file = inside(runDir, path.resolve(runDir, string(input.contentFile)));
  const text = await readPrivate(file, policy.maxContentBytes);
  requireThat(text.trim().length > 0, "intent", "Derived content is empty.");

  return { key, text, source: null, channel: "current" };
};

export const normalizeMaterial = async function normalizeMaterial(input, context) {
  const { policy, store, url } = context;
  const owner = policy.scope === "project" ? policy.repo.id : "karakeep";

  if (input.kind === "document") {
    const source = inspectedDocument(input, context);

    return { key: source.key, text: source.text, channel: source.channel, source, owner };
  }

  if (input.kind === "code-record") {
    const { key, text, source, channel } = await normalizeCodeRecord(input, policy, store);

    return { key, text, source, channel, owner };
  }

  if (input.kind === "source") {
    const source = { url: url(input.url) };
    const key = identity("source", source.url);

    requireThat(!input.contentFile, "intent", "Source bookmarks preserve native captured content.");

    return { key, text: null, source, channel: "current", owner: "original-source" };
  }

  return { ...(await derivedMaterial(input, context)), owner };
};
