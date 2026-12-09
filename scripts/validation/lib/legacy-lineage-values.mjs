import Ajv from "ajv";

const ajv = new Ajv();
export const isRecord = ajv.compile({ type: "object" });
export const isText = ajv.compile({ type: "string" });

export const hasExactKeys = function hasExactKeys(value, expected) {
  if (!isRecord(value)) {
    return false;
  }

  const actual = Object.keys(value).toSorted();
  const wanted = [...expected].toSorted();

  return actual.length === wanted.length && wanted.every((key, index) => key === actual[index]);
};

export const normalize = function normalize(value) {
  return String(value).replaceAll(/\s+/gu, " ").trim();
};

export const sourceUnitKey = function sourceUnitKey(heading, marker) {
  return `${normalize(heading)}\u0000${normalize(marker)}`;
};
