import { isDeepStrictEqual } from "node:util";

const jsonValue = function jsonValue(text, selector) {
  if (!text) {
    return null;
  }

  try {
    return selector(JSON.parse(text));
  } catch {
    return null;
  }
};

const jsonDocument = function jsonDocument(text) {
  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

export const jsonDiffChangesOnlyKey = function jsonDiffChangesOnlyKey(baseText, currentText, key) {
  const base = jsonDocument(baseText);
  const current = jsonDocument(currentText);

  if (!base || !current || !Object.hasOwn(base, key) || !Object.hasOwn(current, key)) {
    return false;
  }

  current[key] = base[key];

  return isDeepStrictEqual(current, base);
};

export const packageVersion = function packageVersion(text) {
  return jsonValue(text, (document) => document.version ?? null);
};

export const manifestVersion = function manifestVersion(text) {
  return jsonValue(text, (document) => document["."] ?? null);
};

export const pluginSource = function pluginSource(text) {
  return jsonValue(text, (document) => document);
};

export const isOpenAiProfileOnlyChange = function isOpenAiProfileOnlyChange(base, current) {
  if (
    !base ||
    !current ||
    !isDeepStrictEqual(base.skills, current.skills) ||
    isDeepStrictEqual(base.openai?.profiles, current.openai?.profiles)
  ) {
    return false;
  }

  const normalized = structuredClone(current);
  normalized.openai = { ...normalized.openai, profiles: base.openai?.profiles };
  normalized.outputs = { ...normalized.outputs, openaiArchive: base.outputs?.openaiArchive };

  return isDeepStrictEqual(normalized, base);
};
