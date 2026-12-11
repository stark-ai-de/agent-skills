import fs from "node:fs";

import { sha256 } from "../lib/legacy-file-identity.mjs";

const parseLockRow = function parseLockRow(line) {
  const [id, stem, shortDigest, longDigest, ...extra] = line.split("\t");

  const publicIdentity =
    /^AC-ADR-\d{3}$/u.test(id) && /^ac-adr-\d{3}-[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(stem);

  const internalIdentity =
    /^AC-INTERNAL-\d{3}$/u.test(id) && /^internal-adr-\d{3}-[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(stem);

  if (
    extra.length ||
    (!publicIdentity && !internalIdentity) ||
    !/^[a-f0-9]{64}$/u.test(shortDigest) ||
    !/^[a-f0-9]{64}$/u.test(longDigest)
  ) {
    return null;
  }

  return { id, stem, shortDigest, longDigest };
};

const collectLockRows = function collectLockRows(lines, rel, locks, fail) {
  for (const [index, line] of lines.slice(2).entries()) {
    if (!line) {
      continue;
    }

    const row = parseLockRow(line);

    if (!row) {
      fail(`${rel}:${index + 3}: malformed decision lock row`);
      continue;
    }

    if (locks.has(row.id)) {
      fail(`${rel}: duplicate ${row.id}`);
      continue;
    }

    locks.set(row.id, { stem: row.stem, shortDigest: row.shortDigest, longDigest: row.longDigest });
  }
};

export const readDecisionLocks = function readDecisionLocks({
  decisionLockFile,
  relative,
  readRegularFile,
  fail,
}) {
  const locks = new Map();
  const rel = relative(decisionLockFile);

  if (!fs.existsSync(decisionLockFile)) {
    fail(`${rel}: missing accepted-decision lock`);

    return locks;
  }

  const lines = readRegularFile(decisionLockFile).split(/\r?\n/u);

  if (lines[0] !== "# schema=1 algorithm=sha256") {
    fail(`${rel}: invalid schema header`);
  }

  if (lines[1] !== "# id\tstem\tshort_decision_sha256\tlong_decision_sha256") {
    fail(`${rel}: invalid column header`);
  }

  collectLockRows(lines, rel, locks, fail);

  return locks;
};

export const validateDecisionLock = function validateDecisionLock({
  lock,
  lockId,
  lockFile,
  short,
  long,
  stem,
  fail,
}) {
  if (!lock) {
    fail(`${lockFile}: missing ${lockId} accepted-decision lock`);

    return;
  }

  if (!short || !long) {
    return;
  }

  if (lock.stem !== stem) {
    fail(`${lockId}: accepted stem drifted from ${lock.stem}`);
  }

  if (lock.shortDigest !== sha256(short.decision)) {
    fail(`${lockId}: Short Decision summary drifted from its accepted lock`);
  }

  if (lock.longDigest !== sha256(long.decision)) {
    fail(`${lockId}: Long Decision drifted from its accepted lock`);
  }
};
