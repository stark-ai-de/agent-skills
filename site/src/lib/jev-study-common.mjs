const OURS = "jev_next_skill";
const HUSSI = ["hussi_original", "hussi_session_control"];
const ARMS = [OURS, ...HUSSI];
const CATALOG_SHA = "4f7b6e2d7a71d495bce85cae62eaf0a104289f156eab9e948ef96b9e1f93759e";
const MODEL = "jev-1.13.0";

const SPECS = [
  {
    id: "next-skill-matched48",
    label: "Matched tasks",
    skill: 80,
    none: 16,
    repetitions: 2,
    arms: ARMS,
  },
  {
    id: "next-skill-hidden32",
    label: "Independent confirmation",
    skill: 48,
    none: 16,
    repetitions: 2,
    arms: ARMS,
  },
  {
    id: "next-skill-dev9",
    label: "Development smoke",
    skill: 8,
    none: 1,
    repetitions: 1,
    arms: [OURS],
  },
];

/** @type {(condition: boolean, message: string) => asserts condition} */
export const requireEvidence = (condition, message) => {
  if (!condition) {
    throw new Error(`Jev next-skill comparison: ${message}`);
  }
};

/**
 * @param {number} value - Observed integer.
 */
export const integer = (value) => Number.isSafeInteger(value) && value >= 0;

/**
 * @param {number[]} values - Validated observation counts.
 */
export const sum = (values) => values.reduce((total, value) => total + value, 0);

export const studyIdentity = { OURS, HUSSI, ARMS, CATALOG_SHA, MODEL, SPECS };
