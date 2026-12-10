import { sectionText } from "../lib/markdown-contract.mjs";

export const tripletSource = (file, match, { readRegularFile, relative }) => {
  const text = readRegularFile(file);
  const [, stem, rawId, slug, variant] = match;

  return {
    text,
    rel: relative(file),
    stem,
    rawId,
    slug,
    variant,
    idNumber: Number(rawId),
    lines: text.split(/\r?\n/u),
  };
};

const validateGuideStructure = (rel, text, fail) => {
  if (!/non-normative/iu.test(text)) {
    fail(`${rel}: Guide must state that it is non-normative`);
  }

  if (/^## (?:Decision|Decision summary|Rules)$/mu.test(text)) {
    fail(`${rel}: Guide must not define normative Decision or Rules sections`);
  }
};

export const variantDecision = (rel, text, variant, fail) => {
  if (variant === "guide") {
    validateGuideStructure(rel, text, fail);

    return "";
  }

  const headings =
    variant === "short" ? ["Decision summary"] : ["Context", "Decision", "Consequences"];

  for (const heading of headings) {
    if (!sectionText(text, heading)) {
      fail(
        `${rel}: ${variant === "short" ? "Short" : "Long"} must contain a non-empty ${heading} section`,
      );
    }
  }

  return sectionText(text, variant === "short" ? "Decision summary" : "Decision");
};

export const validateVariantCounts = (idRecords, label, { fail, variants }) => {
  for (const variant of variants) {
    const count = idRecords.filter((record) => record.variant === variant).length;

    if (count !== 1) {
      fail(`${label}: expected exactly one .${variant}.md variant; found ${count}`);
    }
  }
};
