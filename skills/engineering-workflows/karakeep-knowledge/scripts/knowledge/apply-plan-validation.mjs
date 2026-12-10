import { validateSnapshot } from "./snapshot-validation.mjs";
import { readJson, readPrivate } from "./state.mjs";
import { hash } from "./content-identity.mjs";
import { inside, requireThat } from "./knowledge-input.mjs";
import { eligible } from "./git.mjs";

const validateNormalized = function validateNormalized(item, check) {
  requireThat(
    hash({
      ...check,
      meta: {
        ...check.meta,
        asOf: item.meta.asOf,
        creationOperation: item.meta.creationOperation,
      },
    }) === hash(item),
    "needs_replan",
    "Planned content differs from the validated intent.",
  );
};

const validateRetirementSource = function validateRetirementSource(item, previous, inspection) {
  const canonical = inspection.source.documents.find(
    (document) => document.channel === "canonical" && document.path === previous.meta.source.path,
  );

  requireThat(
    item.meta.lifecycle === "retired"
      ? !canonical && previous.meta.channel === "canonical"
      : canonical?.contentHash === previous.contentHash && previous.meta.channel === "draft",
    "plan",
    "Retirement is not supported by the source tree.",
  );
  requireThat(
    item.text === previous.fields.text &&
      item.title === previous.fields.title &&
      item.contentHash === previous.contentHash &&
      hash({ ...item.meta, lifecycle: previous.meta.lifecycle, asOf: previous.meta.asOf }) ===
        hash(previous.meta),
    "plan",
    "Retirement may only change provenance lifecycle.",
  );
};

const validateRetirement = function validateRetirement(item, { store, inspection, policy }) {
  const previous = store.entries[item.key];
  requireThat(
    policy.scope === "project" &&
      inspection.source.verified &&
      previous?.owned &&
      previous.project === policy.repo.id &&
      eligible(policy, previous.meta.source.path) &&
      ["retired", "superseded"].includes(item.meta.lifecycle),
    "plan",
    "Unrecognized planned retirement.",
  );
  validateRetirementSource(item, previous, inspection);
};

export const validateApplyPlan = function validateApplyPlan(data, normalized, context) {
  requireThat(
    normalized.every((entry) => data.items.some((item) => item.key === entry.key)) &&
      new Set(data.items.map((item) => item.key)).size === data.items.length &&
      new Set(data.operations.map((operation) => operation.key)).size === data.operations.length,
    "plan",
    "Plan item coverage is invalid.",
  );

  for (const item of data.items) {
    const check = normalized.find((entry) => entry.key === item.key);

    if (check) {
      validateNormalized(item, check);
    } else {
      validateRetirement(item, context);
    }
  }
};

export const readReviewedPlan = async (
  planFile,
  expectPlan,
  { policy: p, digest: policyDigest },
) => {
  inside(p.stateRoot, planFile);
  requireThat(p.writeEnabled, "policy", "Collection writes are disabled by the policy.");
  const raw = await readPrivate(planFile);
  requireThat(
    hash(raw) === expectPlan,
    "needs_replan",
    "The exact reviewed plan digest is required.",
  );
  const data = JSON.parse(raw);
  requireThat(
    data.schemaVersion === 1 && data.policyDigest === policyDigest,
    "needs_replan",
    "Policy or plan format changed.",
  );
  requireThat(/^[a-f0-9-]{36}$/u.test(data.operation), "plan", "Invalid operation identifier.");

  const inspection = await readJson(inside(p.stateRoot, data.inspectionFile));
  const intent = await readJson(inside(p.stateRoot, data.intentFile));

  requireThat(
    hash(inspection) === data.inspectionHash && hash(intent) === data.intentHash,
    "needs_replan",
    "Source inspection or agent intent changed.",
  );

  await validateSnapshot(inspection.source, p);

  return { data, inspection, intent };
};

export const readRecoveryPlan = async (p, r, digest, operation) => {
  const raw = await readPrivate(inside(p.stateRoot, r.planFile));
  const data = JSON.parse(raw);

  requireThat(
    hash(raw) === r.planHash && data.policyDigest === digest && data.operation === operation,
    "needs_replan",
    "Recovery plan or policy changed.",
  );

  return data;
};
