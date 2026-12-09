import { sha256 } from "./evidence-hashes.mjs";

const permittedControlCodes = new Set([0x09, 0x0a, 0x0d]);

const isNonemptyString = (value) =>
  Object(value) !== value &&
  Object.prototype.toString.call(value) === "[object String]" &&
  value.length > 0;

const containsOrdered = (output, values) => {
  if (!Array.isArray(values) || values.length < 2 || !values.every(isNonemptyString)) {
    return false;
  }

  let offset = 0;

  for (const item of values) {
    const index = output.indexOf(item, offset);

    if (index === -1) {
      return false;
    }

    offset = index + item.length;
  }

  return true;
};

const hasExactCount = (output, value, count) =>
  isNonemptyString(value) &&
  Number.isInteger(count) &&
  count >= 0 &&
  output.split(value).length - 1 === count;

export const evaluateAssertion = (assertion, output) => {
  const { operator, value } = assertion;

  switch (operator) {
    case "contains": {
      return isNonemptyString(value) && output.includes(value);
    }

    case "not_contains": {
      return isNonemptyString(value) && !output.includes(value);
    }

    case "ordered": {
      return containsOrdered(output, value);
    }

    case "count_exact": {
      return hasExactCount(output, value, assertion.expected_count);
    }

    default: {
      return false;
    }
  }
};

export const gradingDefinitionHash = (assertions) => {
  const definitions = assertions.map(({ id, operator, value, expected_count: expectedCount }) => {
    const definition = { id, operator, value };

    if (expectedCount !== undefined) {
      definition.expected_count = expectedCount;
    }

    return definition;
  });

  return sha256(JSON.stringify(definitions));
};

export const hasUnsafeControlCharacter = (text) =>
  [...text].some((character) => {
    const codePoint = character.codePointAt(0);

    return (codePoint <= 0x1f && !permittedControlCodes.has(codePoint)) || codePoint === 0x7f;
  });

export const isValidIsoDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value ?? "")) {
    return false;
  }

  const parsed = new Date(`${value}T00:00:00.000Z`);

  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
};
