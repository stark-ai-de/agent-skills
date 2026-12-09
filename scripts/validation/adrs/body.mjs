const sectionText = function sectionText(text, heading) {
  const lines = text.split("\n");
  const start = lines.indexOf(`## ${heading}`);

  if (start === -1) {
    return "";
  }

  const collected = [];

  for (const line of lines.slice(start + 1)) {
    if (line.startsWith("## ")) {
      break;
    }

    collected.push(line);
  }

  return collected.join("\n").trim();
};

const requiredSections = {
  Short: ["Decision", "Context", "Consequences"],
  Long: ["Decision", "Why", "Options", "Consequences"],
  Guide: ["How to apply", "Verification", "Revisit"],
};

const verifyGuide = function verifyGuide(text, addError) {
  if (/^## (?:Decision|Rules)$/mu.test(text)) {
    addError("Guide must not define Decision or Rules sections");
  }

  if (!text.includes("This guide is non-normative.")) {
    addError("Guide must state that it is non-normative");
  }
};

export const validateAdrBody = function validateAdrBody(text, variantLabel, addError) {
  const decision = sectionText(text, "Decision");

  if (variantLabel === "Guide") {
    verifyGuide(text, addError);
  }

  for (const heading of requiredSections[variantLabel]) {
    const content = heading === "Decision" ? decision : sectionText(text, heading);

    if (!content) {
      addError(`${variantLabel} must contain a ${heading} section`);
    }
  }

  return decision;
};
