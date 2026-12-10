import {
  section,
  bullets,
} from "../../../incubator/skills/skill-maintenance/skillopt-setup/scripts/eval-markdown.mjs";

export const extractVisualAssertionLines = function extractVisualAssertionLines(markdown) {
  return bullets(section(markdown, "Visual Assertions"));
};

export const deterministicRegexError = function deterministicRegexError(value) {
  if (/\\\*/u.test(value)) {
    return "suspicious escaped asterisk; use .* for wildcard text or a contains assertion for a literal asterisk";
  }

  try {
    void new RegExp(value, "imu");

    return null;
  } catch (error) {
    return error.message;
  }
};

const deterministicAssertionKinds = new Set([
  "contains",
  "not_contains",
  "regex",
  "section",
  "path",
]);

export const validateDeterministicAssertions = (deterministic, relative, errors) => {
  const invalidAssertions = deterministic.flatMap((assertion) => {
    const separator = assertion.indexOf(":");
    const kind = separator === -1 ? assertion : assertion.slice(0, separator).trim();
    const value = separator === -1 ? "" : assertion.slice(separator + 1).trim();

    if (!deterministicAssertionKinds.has(kind) || !value) {
      return [`${relative}: unsupported deterministic assertion: ${assertion}`];
    }

    const regexError = kind === "regex" ? deterministicRegexError(value) : null;

    return regexError
      ? [`${relative}: invalid deterministic regex ${JSON.stringify(value)}: ${regexError}`]
      : [];
  });

  errors.push(...invalidAssertions);
};
