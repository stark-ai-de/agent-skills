import Ajv2020 from "ajv/dist/2020.js";
import { requireValue } from "../../../incubator/skills/engineering-workflows/change-impact/scripts/input-contract.mjs";

const isBoolean = new Ajv2020().compile({ type: "boolean" });

const validateLedger = function validateLedger(ledger) {
  if (ledger !== undefined) {
    requireValue(
      ledger.schemaVersion === 1 &&
        isBoolean(ledger.complete) &&
        Number.isInteger(ledger.additionalAttempts) &&
        ledger.additionalAttempts >= 0,
      "Invalid provider attempt ledger",
    );
  }
};

export const captureBudget = function captureBudget(captures, ledger) {
  validateLedger(ledger);

  const jevCaptures = captures.filter((capture) => capture.arm === "jev");

  const attemptsKnown = jevCaptures.every(
    (capture) =>
      Number.isInteger(capture.ranking?.usage?.attempts) && capture.ranking.usage.attempts >= 0,
  );

  const capturedAttempts = attemptsKnown
    ? jevCaptures.reduce((sum, capture) => sum + capture.ranking.usage.attempts, 0)
    : null;

  const totalAttempts =
    attemptsKnown && ledger?.complete ? capturedAttempts + ledger.additionalAttempts : null;

  return {
    limit: 100,
    capturedAttempts,
    additionalAttempts: ledger?.additionalAttempts ?? null,
    totalAttempts,
    withinBudget: totalAttempts !== null && totalAttempts <= 100,
  };
};
