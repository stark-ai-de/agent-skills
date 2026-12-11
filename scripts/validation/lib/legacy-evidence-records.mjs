const jsonKind = (value) => Object.prototype.toString.call(value);

const collectStringLeaves = (value, path = [], entries = []) => {
  const kind = jsonKind(value);

  if (kind === "[object String]") {
    entries.push({ path: JSON.stringify(path), value });

    return entries;
  }

  if (kind === "[object Array]") {
    for (const [index, entry] of value.entries()) {
      collectStringLeaves(entry, [...path, ["index", index]], entries);
    }

    return entries;
  }

  if (kind === "[object Object]") {
    for (const [key, entry] of Object.entries(value)) {
      collectStringLeaves(entry, [...path, ["key", key]], entries);
    }
  }

  return entries;
};

const collectByPath = (records) => {
  const byPath = new Map();

  for (const record of records) {
    const current = new Map(collectStringLeaves(record).map(({ path, value }) => [path, value]));
    const paths = new Set([...byPath.keys(), ...current.keys()]);

    for (const path of paths) {
      const values = byPath.get(path) ?? [];
      values.push(current.get(path) ?? "");
      byPath.set(path, values);
    }
  }

  return byPath;
};

const visitDocumentOrder = (records, visitStream) => {
  visitStream(records.flatMap((record) => collectStringLeaves(record).map(({ value }) => value)));
};

export const visitRecordStreams = (records, visitStream) => {
  for (const values of collectByPath(records).values()) {
    visitStream(values);
  }

  visitDocumentOrder(records, visitStream);
};

const compareNumericKeys = (left, right) => {
  const difference = BigInt(left) - BigInt(right);

  if (difference < 0n) {
    return -1;
  }

  return Number(difference > 0n);
};

const visitObjectStreams = (value, visitStream) => {
  const keys = Object.keys(value);
  const isNumericRecord = keys.length > 0 && keys.every((key) => /^(?:0|[1-9]\d*)$/u.test(key));

  if (isNumericRecord) {
    const ordered = keys.toSorted(compareNumericKeys).map((key) => value[key]);
    visitRecordStreams(ordered, visitStream);

    return;
  }

  visitDocumentOrder([value], visitStream);
};

export const visitJsonEvidence = (value, visitors) => {
  const kind = jsonKind(value);

  if (kind === "[object String]") {
    visitors.text(value);

    return;
  }

  if (kind === "[object Array]") {
    visitRecordStreams(value, visitors.stream);

    for (const entry of value) {
      visitJsonEvidence(entry, visitors);
    }

    return;
  }

  if (kind !== "[object Object]") {
    return;
  }

  visitObjectStreams(value, visitors.stream);

  for (const entry of Object.values(value)) {
    visitJsonEvidence(entry, visitors);
  }
};
