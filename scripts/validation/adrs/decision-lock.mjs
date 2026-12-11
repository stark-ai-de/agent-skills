import crypto from "node:crypto";
import fs from "node:fs";

const parseRow = function parseRow(line) {
  const [id, stem, digest, ...extra] = line.split("\t");

  if (
    extra.length ||
    !/^ADR-\d{4}$/u.test(id ?? "") ||
    !/^\d{4}-[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(stem ?? "") ||
    !/^[a-f0-9]{64}$/u.test(digest ?? "")
  ) {
    return null;
  }

  return { id, stem, digest };
};

const verifyHeaders = function verifyHeaders(schema, columns, label, addError) {
  if (schema !== "# schema=1 algorithm=sha256") {
    addError(`${label}: invalid schema header`);
  }

  if (columns !== "# id\tstem\tdecision_sha256") {
    addError(`${label}: invalid column header`);
  }
};

export const readDecisionLock = function readDecisionLock(file, label, addError) {
  const locks = new Map();

  if (!fs.existsSync(file)) {
    addError(`${label} is missing`);

    return locks;
  }

  const [schema, columns, ...rows] = fs.readFileSync(file, "utf-8").split(/\r?\n/u);
  verifyHeaders(schema, columns, label, addError);

  for (const [index, line] of rows.entries()) {
    if (!line) {
      continue;
    }

    const record = parseRow(line);

    if (!record) {
      addError(`${label}:${index + 3}: malformed decision lock row`);
      continue;
    }

    const { id, stem, digest } = record;

    if (locks.has(id)) {
      addError(`${label}: duplicate ${id}`);
      continue;
    }

    locks.set(id, { stem, digest });
  }

  return locks;
};

const immutableStatuses = new Set(["Accepted", "Superseded", "Deprecated", "Rejected"]);

const sha256 = function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
};

export const validateDecisionLock = function validateDecisionLock(
  record,
  long,
  decisionLocks,
  addError,
) {
  const lockId = `ADR-${record.id}`;
  const lock = decisionLocks.get(lockId);

  if (!immutableStatuses.has(long.metadata.Status)) {
    if (lock) {
      addError(`docs/adrs: Proposed ${lockId} must not have an accepted decision lock`);
    }

    return;
  }

  if (!lock) {
    addError(`docs/adrs: ${lockId} is ${long.metadata.Status} but has no decision lock`);

    return;
  }

  if (lock.stem !== record.stem) {
    addError(`docs/adrs: ${lockId} accepted stem drifted from ${lock.stem}`);
  }

  if (lock.digest !== sha256(long.decision)) {
    addError(`docs/adrs: ${lockId} Decision drifted from its accepted lock`);
  }
};
