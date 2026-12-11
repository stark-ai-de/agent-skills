import { frontmatterRejections } from "./promotion-frontmatter.mjs";

const FORBIDDEN_OPTIMIZER_PATTERN = /codex[-_\s]?opt/iu;

const mixedCharacters = function mixedCharacters(token) {
  return /[a-z]/u.test(token) && /[A-Z]/u.test(token) && /\d/u.test(token);
};

const containsSecretLikeString = function containsSecretLikeString(text) {
  if (/sk-[A-Za-z0-9_-]{20,}/u.test(text)) {
    return true;
  }

  const knownSecretPrefix = /\b(?:ghp_|github_pat_|xox[baprs]-|AKIA|ASIA)[A-Za-z0-9_/-]{12,}\b/u;

  if (knownSecretPrefix.test(text)) {
    return true;
  }

  const genericToken = /(?<![A-Za-z0-9+/=._-])[A-Za-z0-9+/=._-]{40,}(?![A-Za-z0-9+/=._-])/gu;

  for (const [token] of text.matchAll(genericToken)) {
    const mixedAlphaNumeric = mixedCharacters(token);
    const encodedPayload = token.length % 4 === 0 && /^[A-Za-z0-9+/]+={1,2}$/u.test(token);

    if (mixedAlphaNumeric || encodedPayload) {
      return true;
    }
  }

  return false;
};

const candidateBodyRejections = function candidateBodyRejections(body) {
  const reasons = [];

  for (const [failed, reason] of [
    [body.split(/\r?\n/u).length > 500, "candidate body exceeds 500 lines"],
    [containsSecretLikeString(body), "candidate contains a secret-like string"],
    [/\/home\/|\/Users\/|[A-Z]:\\/u.test(body), "candidate contains a private local path"],
    [/\.agents\//u.test(body), "candidate depends on a local optimizer workspace path"],
    [
      FORBIDDEN_OPTIMIZER_PATTERN.test(body),
      "candidate references an unsupported optimizer source",
    ],
    [
      /^##\s+Rubric\b/imu.test(body) || /^#\s+.*Eval Proof\b/imu.test(body),
      "candidate appears to copy eval or rubric material into SKILL.md",
    ],
  ]) {
    if (failed) {
      reasons.push(reason);
    }
  }

  return reasons;
};

const removedGuidance = function removedGuidance(original, candidate) {
  const reasons = [];
  const safetyHeading = /##\s+[Ss][Aa][Ff][Ee][Tt][Yy] [Rr][Uu][Ll][Ee][Ss]/u;

  if (safetyHeading.test(original) && !safetyHeading.test(candidate)) {
    reasons.push("candidate removes the Safety rules section");
  }

  for (const [name, pattern] of [
    ["approval", /\b[Aa][Pp][Pp][Rr][Oo][Vv][Aa][Ll]\b/u],
    ["secret", /\b[Ss][Ee][Cc][Rr][Ee][Tt]\b/u],
  ]) {
    if (pattern.test(original) && !pattern.test(candidate)) {
      reasons.push(`candidate drops existing ${name} guidance`);
    }
  }

  return reasons;
};

export const rejectReasons = function rejectReasons(
  original,
  candidate,
  candidateFrontmatter,
  originalFrontmatter,
) {
  return [
    ...frontmatterRejections(candidateFrontmatter, originalFrontmatter),
    ...candidateBodyRejections(candidate),
    ...removedGuidance(original, candidate),
  ];
};
