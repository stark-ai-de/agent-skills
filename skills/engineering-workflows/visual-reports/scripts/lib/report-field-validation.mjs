const idPattern = /^[a-z][a-z0-9-]*$/u;

const assert = (condition, message) => {
  if (!condition) {
    throw new TypeError(message);
  }
};

const object = (value, label) =>
  assert(
    value !== null && [null, Object.prototype].includes(Object.getPrototypeOf(value ?? false)),
    `${label}: object required`,
  );

const text = (value, label, empty = false) =>
  assert(
    Object.getPrototypeOf(value ?? false) === String.prototype &&
      (empty || value.trim().length > 0),
    `${label}: string required`,
  );

const list = (value, label, empty = false) =>
  assert(Array.isArray(value) && (empty || value.length > 0), `${label}: array required`);

const number = (value, label, min = -Infinity, max = Infinity) =>
  assert(
    Number.isFinite(value) && value >= min && value <= max,
    `${label}: finite number in [${min}, ${max}] required`,
  );

const strings = (value, label, empty = false) => {
  list(value, label, empty);

  for (const item of value) {
    text(item, label);
  }
};

const ids = function ids(items, label) {
  const seen = new Set();

  for (const item of items) {
    assert(idPattern.test(item.id), `${label}: invalid id`);
    assert(!seen.has(item.id), `${label}: duplicate id ${item.id}`);
    seen.add(item.id);
  }

  return seen;
};

const refs = function refs(value, known) {
  strings(value, "sourceIds", true);

  for (const id of value) {
    assert(known.has(id), `Unknown source ${id}`);
  }
};

export const reportFields = Object.freeze({
  assert,
  object,
  text,
  list,
  number,
  strings,
  ids,
  refs,
});
