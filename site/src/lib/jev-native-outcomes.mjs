import Ajv2020 from "ajv/dist/2020.js";
import { fail, key } from "./jev-native-cases.mjs";

const ajv = new Ajv2020();
const isString = ajv.compile({ type: "string" });
const isBoolean = ajv.compile({ type: "boolean" });

const codes = ajv.compile({
  type: "array",
  uniqueItems: true,
  items: { type: "string", pattern: "^[0-9]{3}$" },
});

/**
 * @param {import("./jev-native-next-skill-contract.d.mts").NativeObservation} row - Recorded Native observation.
 * @param {Map<string, string>} pairs - Expected paired task categories.
 * @param {Set<string>} seen - Recorded observation identities.
 */
const validatePair = function validatePair(row, pairs, seen) {
  fail(
    isString(row.case_id) &&
      [0, 1].includes(row.rep) &&
      pairs.get(key(row)) === row.category &&
      !seen.has(key(row)),
    "Native has unpaired, duplicate or recategorized observations",
  );
  seen.add(key(row));
};

/**
 * @param {import("./jev-native-next-skill-contract.d.mts").NativeObservation} row - Recorded Native observation.
 */
const validateAccounting = function validateAccounting(row) {
  fail(
    isBoolean(row.correct) &&
      (row.error === null || (isString(row.error) && row.error.length > 0)) &&
      isBoolean(row.timed_out) &&
      Array.isArray(row.invariant_violations) &&
      row.invariant_violations.length === 0,
    "invalid outcome/invariant accounting",
  );
};

/**
 * @param {number} value - Recorded duration.
 * @param {boolean} zeroAllowed - Whether zero is permitted.
 */
const validDuration = (value, zeroAllowed) =>
  Number.isFinite(value) && (zeroAllowed ? value >= 0 : value > 0);

/**
 * @param {import("./jev-native-next-skill-contract.d.mts").NativeObservation} row - Recorded Native observation.
 */
const validateTiming = function validateTiming(row) {
  // Never turn a missing turn event or censored deadline into a fast bar.
  fail(
    !row.timed_out &&
      validDuration(row.selector_ms, false) &&
      validDuration(row.preparation_ms, true) &&
      validDuration(row.model_turn_ms, false) &&
      Math.abs(row.selector_ms - row.preparation_ms - row.model_turn_ms) <= 0.001,
    "missing, censored or inconsistent timing; cannot publish Native factor",
  );
};

/**
 * @param {import("./jev-native-next-skill-contract.d.mts").NativeObservation} row - Recorded Native observation.
 */
const validateAnswer = function validateAnswer(row) {
  fail(
    ["next_skill", "none", "clarify", "error"].includes(row.status) &&
      codes(row.selected_codes) &&
      row.selected_codes.length <= 1 &&
      (row.status === "next_skill") === (row.selected_codes.length === 1) &&
      (row.status === "error") === (row.error !== null),
    "malformed native answer",
  );
  fail(
    codes(row.allowed_codes) &&
      codes(row.forbidden_codes) &&
      (row.category === "skill" ? row.allowed_codes.length > 0 : row.allowed_codes.length === 0),
    "missing or malformed sanitized scoring metadata",
  );
};

/**
 * @param {import("./jev-native-next-skill-contract.d.mts").NativeObservation} row - Recorded Native observation.
 */
const validateScoring = function validateScoring(row) {
  const correct =
    row.error === null &&
    (row.category === "none"
      ? row.status === "none" && row.selected_codes.length === 0
      : row.status === "next_skill" &&
        row.allowed_codes.includes(row.selected_codes[0]) &&
        !row.forbidden_codes.includes(row.selected_codes[0]));

  fail(row.correct === correct, "correctness disagrees with accepted-answer scoring");
};

/**
 * @param {import("./jev-native-next-skill-contract.d.mts").NativeObservation[]} observations - Recorded Native observations.
 * @param {Map<string, string>} pairs - Expected paired task categories.
 */
export const validateNativeObservations = function validateNativeObservations(observations, pairs) {
  /** @type {Set<string>} */
  const seen = new Set();

  for (const row of observations) {
    validatePair(row, pairs, seen);
    validateAccounting(row);
    validateTiming(row);
    validateAnswer(row);
    validateScoring(row);
  }

  fail(seen.size === pairs.size, "Native case set differs");
};
