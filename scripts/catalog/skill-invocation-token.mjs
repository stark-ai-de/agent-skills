import Ajv2020 from "ajv/dist/2020.js";

const isString = new Ajv2020().compile({ type: "string" });

export const containsKnownSkillInvocationToken = function containsKnownSkillInvocationToken(
  text,
  knownSkillNames,
) {
  if (!isString(text) || !text) {
    return false;
  }

  const names = knownSkillNames instanceof Set ? knownSkillNames : new Set(knownSkillNames);

  const completeTokenPattern =
    /(?<prefix>^|[^\p{L}\p{N}_$-])\$(?<skill>[a-z0-9]+(?:-[a-z0-9]+)*)(?![\p{L}\p{N}_-])/gu;

  for (const match of text.matchAll(completeTokenPattern)) {
    if (names.has(match[2])) {
      return true;
    }
  }

  return false;
};
