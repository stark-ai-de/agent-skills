import { sectionText, withoutHeadingSections } from "./markdown-headings.mjs";

const validateGuide = function validateGuide(text, rel, fail, requiresPrimarySource) {
  if (!/non-normative/iu.test(text)) {
    fail(`${rel}: Guide must state that it is non-normative`);
  }

  if (/^## (?:Decision|Decision summary|Rules)$/mu.test(text)) {
    fail(`${rel}: Guide must not define normative Decision or Rules sections`);
  }

  if (
    requiresPrimarySource &&
    !/https:\/\//u.test(withoutHeadingSections(text, "Decision lineage"))
  ) {
    fail(`${rel}: Guide must include at least one primary source link outside Decision lineage`);
  }
};

const validateLong = function validateLong(text, rel, fail) {
  const decision = sectionText(text, "Decision");

  for (const heading of ["Context", "Decision", "Consequences"]) {
    if (!sectionText(text, heading)) {
      fail(`${rel}: Long must contain a non-empty ${heading} section`);
    }
  }

  return decision;
};

export const validateDecisionSections = function validateDecisionSections({
  text,
  rel,
  variant,
  fail,
  requiresPrimarySource,
}) {
  if (variant === "short") {
    const decision = sectionText(text, "Decision summary");

    if (!decision) {
      fail(`${rel}: Short must contain a non-empty Decision summary section`);
    }

    return decision;
  }

  if (variant === "long") {
    return validateLong(text, rel, fail);
  }

  validateGuide(text, rel, fail, requiresPrimarySource);

  return "";
};
