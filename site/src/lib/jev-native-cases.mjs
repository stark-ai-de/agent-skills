import { measurementSeries } from "./jev-measurement-series.mjs";

const STUDY = "next-skill-hidden32";

const EXPECTED = {
  tasks_sha256: "73c945cea4c8db97975690084e40c9d618a705c59d8d01d4b2764b7fa6d47301",
  catalog_sha256: "4f7b6e2d7a71d495bce85cae62eaf0a104289f156eab9e948ef96b9e1f93759e",
};

export const fail = (ok, why) => {
  if (!ok) {
    throw new Error(`Native next-skill comparison: ${why}`);
  }
};

export const members = (left, right) =>
  Array.isArray(left) &&
  left.length === right.length &&
  new Set(left).size === left.length &&
  left.every((item) => right.includes(item));

export const key = (row) => `${row.case_id}:${row.rep}`;

const originalConfirmed = function originalConfirmed(study) {
  return (
    study?.study_id === STUDY &&
    study.comparison_valid === true &&
    study.gate?.passed === true &&
    study.all_recorded_invariants_passed === true &&
    study.halt_reason === null
  );
};

const validateOriginal = function validateOriginal(study) {
  measurementSeries(study);
  fail(originalConfirmed(study), "invalid original confirmation");

  for (const [field, expected] of Object.entries(EXPECTED)) {
    fail(study.provenance?.[field] === expected, `original ${field} changed`);
  }
};

const validateCases = function validateCases(rows) {
  const cases = new Map();

  for (const row of rows) {
    fail(
      [0, 1].includes(row.rep) && ["skill", "none"].includes(row.category),
      "invalid original task category/repetition",
    );
    const seen = cases.get(row.case_id) ?? { category: row.category, reps: [] };
    fail(seen.category === row.category, "original task category varies");
    seen.reps.push(row.rep);
    cases.set(row.case_id, seen);
  }

  fail(
    cases.size === 32 &&
      [...cases.values()].every((item) => members(item.reps, [0, 1])) &&
      [...cases.values()].filter((item) => item.category === "skill").length === 24,
    "original 24 skill / 8 NONE split changed",
  );
};

export const expectedCases = function expectedCases(study) {
  validateOriginal(study);
  const rows = study.observations.filter((row) => row.arm === "jev_next_skill");
  fail(
    rows.length === 64 && new Set(rows.map(key)).size === 64,
    "original task/repetition coverage changed",
  );
  validateCases(rows);

  return new Map(rows.map((row) => [key(row), row.category]));
};

export const nativeIdentity = { STUDY, EXPECTED };
