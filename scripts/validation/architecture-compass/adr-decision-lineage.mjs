import { hasExactKeys } from "../lib/legacy-lineage-values.mjs";

const validateSources = function validateSources(sources, context) {
  const { relationRel, sourceIds, fail } = context;

  for (const source of sources) {
    if (!/^ADR-\d{4}$/u.test(source ?? "")) {
      fail(`${relationRel}: source must be ADR-NNNN; found ${JSON.stringify(source)}`);
    } else if (sourceIds.has(source)) {
      fail(`${relationRel}: duplicate lineage source ${source}`);
    }

    sourceIds.add(source);
  }
};

const validateRelation = function validateRelation(relation, context) {
  const { relationRel, relationTypes, sourceIds, allowedLineageRelations, fail } = context;

  if (!hasExactKeys(relation, ["sources", "type"])) {
    fail(`${relationRel}: must contain exactly type and sources`);

    return;
  }

  if (!allowedLineageRelations.has(relation.type)) {
    fail(`${relationRel}: unsupported relation ${JSON.stringify(relation.type)}`);
  }

  if (relationTypes.has(relation.type)) {
    fail(`${relationRel}: duplicate relation type ${relation.type}`);
  }

  relationTypes.add(relation.type);

  if (!Array.isArray(relation.sources) || relation.sources.length === 0) {
    fail(`${relationRel}: sources must be a non-empty array`);

    return;
  }

  if (relation.type === "consolidates" && relation.sources.length < 2) {
    fail(`${relationRel}: consolidates requires at least two sources`);
  }

  validateSources(relation.sources, { relationRel, sourceIds, fail });
};

const validateRelations = function validateRelations(entry, context) {
  const { entryRel, fail, allowedLineageRelations } = context;

  if (!new Set(["material", "independent"]).has(entry.disposition)) {
    fail(`${entryRel}: disposition must be material or independent`);
  }

  if (!Array.isArray(entry.relations)) {
    fail(`${entryRel}: relations must be an array`);

    return false;
  }

  if (entry.disposition === "material" && entry.relations.length === 0) {
    fail(`${entryRel}: material disposition requires at least one relation`);
  }

  if (entry.disposition === "independent" && entry.relations.length !== 0) {
    fail(`${entryRel}: independent disposition must not define relations`);
  }

  const relationTypes = new Set();
  const sourceIds = new Set();

  for (const [index, relation] of entry.relations.entries()) {
    validateRelation(relation, {
      relationRel: `${entryRel}.relations[${index}]`,
      relationTypes,
      sourceIds,
      allowedLineageRelations,
      fail,
    });
  }

  return true;
};

const inspectDecision = function inspectDecision(entry, context) {
  const { entryRel, decisions, state, fail } = context;

  if (!hasExactKeys(entry, ["disposition", "id", "relations"])) {
    fail(`${entryRel}: must contain exactly id, disposition, and relations`);

    return;
  }

  if (!/^AC-ADR-\d{3}$/u.test(entry.id ?? "")) {
    fail(`${entryRel}: id must be AC-ADR-NNN`);

    return;
  }

  const idNumber = Number(entry.id.slice("AC-ADR-".length));

  if (idNumber <= state.previousNumber) {
    fail(`${entryRel}: decisions must be sorted by ascending ID`);
  }

  state.previousNumber = idNumber;

  if (decisions.has(entry.id)) {
    fail(`${entryRel}: duplicate ${entry.id}`);

    return;
  }

  if (validateRelations(entry, context)) {
    decisions.set(entry.id, entry);
  }
};

const readManifest = function readManifest(text, rel, fail) {
  let manifest;

  try {
    manifest = JSON.parse(text);
  } catch (error) {
    fail(`${rel}: invalid JSON: ${error.message}`);

    return null;
  }

  if (!hasExactKeys(manifest, ["decisions", "schema"])) {
    fail(`${rel}: top level must contain exactly schema and decisions`);

    return null;
  }

  if (manifest.schema !== 1) {
    fail(`${rel}: schema must be 1`);
  }

  if (!Array.isArray(manifest.decisions)) {
    fail(`${rel}: decisions must be an array`);

    return null;
  }

  return manifest;
};

export const readDecisionLineage = function readDecisionLineage(context) {
  const { decisionLineageFile, relative, readRegularFile, fail, expectedAdrIds } = context;
  const rel = relative(decisionLineageFile);
  const text = readRegularFile(decisionLineageFile);
  const manifest = readManifest(text, rel, fail);
  const decisions = new Map();

  if (!manifest) {
    return decisions;
  }

  if (manifest.decisions.length !== expectedAdrIds.length) {
    fail(
      `${rel}: expected ${expectedAdrIds.length} lineage dispositions; found ${manifest.decisions.length}`,
    );
  }

  const state = { previousNumber: 0 };

  for (const [index, entry] of manifest.decisions.entries()) {
    inspectDecision(entry, {
      ...context,
      entryRel: `${rel}:decisions[${index}]`,
      decisions,
      state,
    });
  }

  return decisions;
};
