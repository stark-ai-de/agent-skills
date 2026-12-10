import { stripSerializedConfigComments } from "./command-comments.mjs";

const closingMarkers = new Set(["}", "]"]);
const sourceKeys = new Set(["source", "from"]);
const whitespace = /\s/u;

const stringEnd = (text, start) => {
  let index = start + 1;

  while (index < text.length && text[index] !== '"') {
    index += text[index] === "\\" ? 2 : 1;
  }

  return Math.min(index + 1, text.length);
};

const precedesClosingMarker = (text, start) => {
  let index = start;

  while (whitespace.test(text[index] ?? "")) {
    index += 1;
  }

  return closingMarkers.has(text[index]);
};

const removeJsonTrailingCommas = (text) => {
  let output = "";
  let index = 0;

  while (index < text.length) {
    const character = text[index];

    if (character === '"') {
      const end = stringEnd(text, index);
      output += text.slice(index, end);
      index = end;

      continue;
    }

    if (character !== "," || !precedesClosingMarker(text, index + 1)) {
      output += character;
    }

    index += 1;
  }

  return output;
};

export const parseStructuredJsonConfig = (text) => {
  const trimmed = text.trim();

  if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) {
    return null;
  }

  try {
    return JSON.parse(removeJsonTrailingCommas(stripSerializedConfigComments(text, "jsonc")));
  } catch {
    return null;
  }
};

const jsonKind = Object.prototype.toString;

const stringsInArray = (value) =>
  Array.isArray(value)
    ? value.filter((argument) => jsonKind.call(argument) === "[object String]")
    : [];

const collectCommandObject = (value, result) => {
  if (jsonKind.call(value.command) === "[object String]") {
    result.specs.push({ command: value.command, args: stringsInArray(value.args) });
  }

  for (const [key, item] of Object.entries(value)) {
    if (sourceKeys.has(key) && jsonKind.call(item) === "[object String]") {
      result.sourceValues.push(item);
    }

    if (key === "args") {
      result.sourceValues.push(...stringsInArray(item));
    }

    collect(item, result);
  }
};

const collect = (value, result) => {
  if (Array.isArray(value)) {
    for (const item of value) {
      collect(item, result);
    }
  } else if (jsonKind.call(value) === "[object Object]") {
    collectCommandObject(value, result);
  }
};

export const collectJsonCommandSpecs = (value) => {
  const result = { specs: [], sourceValues: [] };
  collect(value, result);

  return result;
};
