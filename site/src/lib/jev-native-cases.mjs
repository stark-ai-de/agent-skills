import { matchesFlag, sameMembers } from "./jev-next-skill-evidence.mjs";
import { measurementSeries } from "./jev-measurement-series.mjs";

const STUDY = "next-skill-hidden32";

const EXPECTED = {
  tasks_sha256: "73c945cea4c8db97975690084e40c9d618a705c59d8d01d4b2764b7fa6d47301",
  catalog_sha256: "4f7b6e2d7a71d495bce85cae62eaf0a104289f156eab9e948ef96b9e1f93759e",
};

/** @type {(condition: boolean, message: string) => asserts condition} */
export const fail = (ok, why) => {
  if (!ok) {
    throw new Error(`Native next-skill comparison: ${why}`);
  }
};

/**
 * @param {{case_id: string, rep: number}} row - Observation identity.
 */
export const key = (row) => `${row.case_id}:${row.rep}`;

/**
 * @param {import("./jev-next-skill-contract.d.mts").NextSkillStudy} study - Validated confirmation cohort.
 */
const originalConfirmed = function originalConfirmed(study) {
  return (
    study?.study_id === STUDY &&
    matchesFlag(study.comparison_valid, true) &&
    matchesFlag(study.gate?.passed, true) &&
    matchesFlag(study.all_recorded_invariants_passed, true) &&
    study.halt_reason === null
  );
};

/**
 * @param {import("./jev-next-skill-contract.d.mts").NextSkillStudy} study - Validated confirmation cohort.
 */
const validateOriginal = function validateOriginal(study) {
  measurementSeries(study);
  fail(originalConfirmed(study), "invalid original confirmation");

  /** @type {(keyof typeof EXPECTED)[]} */
  const fields = ["tasks_sha256", "catalog_sha256"];

  for (const field of fields) {
    fail(study.provenance[field] === EXPECTED[field], `original ${field} changed`);
  }
};

/**
 * @param {import("./jev-next-skill-contract.d.mts").NextSkillStudy["observations"][number][]} rows - Original candidate observations.
 */
const validateCases = function validateCases(rows) {
  /** @type {Map<string, {category: string, reps: number[]}>} */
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
      [...cases.values()].every((item) => sameMembers(item.reps, [0, 1])) &&
      [...cases.values()].filter((item) => item.category === "skill").length === 24,
    "original 24 skill / 8 NONE split changed",
  );
};

/**
 * @param {import("./jev-next-skill-contract.d.mts").NextSkillStudy} study - Validated confirmation cohort.
 */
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
