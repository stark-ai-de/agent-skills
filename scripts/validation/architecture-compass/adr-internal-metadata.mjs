import { validateTripletDatesAndOwner, validateTripletIdentity } from "./adr-triplet-metadata.mjs";

const validateInternalIdentity = function validateInternalIdentity(context) {
  const {
    metadata,
    expectedId,
    titleMatch,
    rel,
    fail,
    allowedStatuses,
    expectedInternalStems,
    idNumber,
    stem,
    isIsoDate,
  } = context;

  validateTripletIdentity({ metadata, expectedId, titleMatch, rel, fail });

  if (!allowedStatuses.has(metadata.get("Status"))) {
    fail(`${rel}: internal Status must be Accepted or Superseded for shipped runtime records`);
  }

  const expectedStem = expectedInternalStems.get(idNumber);

  if (expectedStem && stem !== expectedStem) {
    fail(`${rel}: approved internal inventory stem for ${expectedId} is ${expectedStem}`);
  }

  validateTripletDatesAndOwner({ metadata, rel, fail, isIsoDate });
};

const validateInternalScope = function validateInternalScope(context) {
  const { metadata, rel, fail, internalAllowedCategories } = context;

  if (metadata.get("Scope") !== "skill-runtime-internal") {
    fail(`${rel}: Scope must be skill-runtime-internal`);
  }

  if (!internalAllowedCategories.has(metadata.get("Category"))) {
    fail(`${rel}: Category must use the Architecture Compass taxonomy`);
  }

  if (metadata.get("Adoptable") !== "false") {
    fail(`${rel}: Adoptable must be false`);
  }

  if (metadata.get("Visibility") !== "Internal") {
    fail(`${rel}: Visibility must be Internal`);
  }

  if (metadata.get("Public catalog") !== "Excluded") {
    fail(`${rel}: Public catalog must be Excluded`);
  }
};

export const validateInternalTripletMetadata = function validateInternalTripletMetadata(context) {
  validateInternalIdentity(context);
  validateInternalScope(context);
};
