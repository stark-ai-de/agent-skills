import { validateTripletDatesAndOwner, validateTripletIdentity } from "./adr-triplet-metadata.mjs";

const validatePublicIdentity = function validatePublicIdentity(context) {
  const { metadata, rawId, rel, stem, idNumber, fail, allowedStatuses, expectedStems } = context;

  const expectedId = `AC-ADR-${rawId}`;

  if (!allowedStatuses.has(metadata.get("Status"))) {
    fail(`${rel}: Architecture Compass guardrails must be Accepted or Superseded`);
  }

  const expectedStem = expectedStems.get(idNumber);

  if (expectedStem && stem !== expectedStem) {
    fail(`${rel}: approved inventory stem for ${expectedId} is ${expectedStem}`);
  }
};

const validatePublicScope = function validatePublicScope(context) {
  const {
    metadata,
    rawId,
    rel,
    idNumber,
    fail,
    skillRuntimeIds,
    allowedCategories,
    expectedCategories,
  } = context;

  const expectedScope = skillRuntimeIds.has(idNumber) ? "skill-runtime" : "target-repository";

  if (metadata.get("Scope") !== expectedScope) {
    fail(`${rel}: Scope must be ${expectedScope} for AC-ADR-${rawId}`);
  }

  const category = metadata.get("Category");

  if (!allowedCategories.has(category)) {
    fail(`${rel}: Category "${category}" is not in the Architecture Compass taxonomy`);
  }

  const expectedCategory = expectedCategories.get(idNumber);

  if (expectedCategory && category !== expectedCategory) {
    fail(`${rel}: Category must be ${expectedCategory} for AC-ADR-${rawId}`);
  }
};

const validateAdoptability = function validateAdoptability(context) {
  const { metadata, rel, idNumber, fail, skillRuntimeIds } = context;

  const expectedAdoptable =
    skillRuntimeIds.has(idNumber) || metadata.get("Status") === "Superseded" ? "false" : "true";

  if (metadata.get("Adoptable") !== expectedAdoptable) {
    let adoptabilityScope = "target-repository ADRs";

    if (skillRuntimeIds.has(idNumber)) {
      adoptabilityScope = "skill-runtime ADRs";
    } else if (metadata.get("Status") === "Superseded") {
      adoptabilityScope = "Superseded target-repository ADRs";
    }

    fail(`${rel}: Adoptable must be ${expectedAdoptable} for ${adoptabilityScope}`);
  }
};

export const validatePublicTripletMetadata = function validatePublicTripletMetadata(context) {
  validateTripletIdentity({ ...context, expectedId: `AC-ADR-${context.rawId}` });
  validatePublicIdentity(context);
  validateTripletDatesAndOwner(context);
  validatePublicScope(context);
  validateAdoptability(context);
};
