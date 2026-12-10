import { withoutHeadingSections } from "./markdown-headings.mjs";
import { variantDecision } from "./triplet-variants.mjs";

export const validateDecisionSections = ({ text, rel, variant, fail, requiresPrimarySource }) => {
  const decision = variantDecision(rel, text, variant, fail);

  if (
    variant === "guide" &&
    requiresPrimarySource &&
    !/https:\/\//u.test(withoutHeadingSections(text, "Decision lineage"))
  ) {
    fail(`${rel}: Guide must include at least one primary source link outside Decision lineage`);
  }

  return decision;
};
