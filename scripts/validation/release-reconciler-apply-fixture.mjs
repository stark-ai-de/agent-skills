import assert from "node:assert/strict";
import { applyReleaseReconciliation } from "../lib/github-release-reconciliation.mjs";
import { expectedRelease, releaseSha, tag } from "./release-reconciler-fixtures.mjs";

export const applySequence = function applySequence(
  observations,
  {
    failOperations = [],
    maxObservationRetries = 5,
    waitBeforeObserve = () => {
      // Fixture observations advance immediately without a production retry delay.
    },
  } = {},
) {
  const remaining = [...observations];
  const executed = [];

  const result = applyReleaseReconciliation({
    tag,
    releaseSha,
    expectedRelease,
    observe: () => {
      assert.ok(remaining.length > 0, "test observation sequence exhausted");

      return remaining.shift();
    },
    execute: (operation) => {
      executed.push(operation);

      if (failOperations.includes(executed.length - 1)) {
        throw new Error("simulated mutation race");
      }
    },
    maxObservationRetries,
    waitBeforeObserve,
  });

  return { result, executed, remaining };
};
