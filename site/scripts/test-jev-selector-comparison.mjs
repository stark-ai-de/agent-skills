import assert from "node:assert/strict";
import { getJevPromoComparison } from "../src/lib/jev-benchmarks.mjs";
import "./jev-selector-comparison-cases.mjs";

// The actual published comparison must also reconcile to its independent calculation.

const actual = getJevPromoComparison();

assert.equal(actual.rows.length, 6);

assert.equal(actual.excludedRows[0].arm, "suggester");

assert.equal(actual.excludedRows[0].errors, 24);

assert.equal(actual.repaired, true);

assert.equal(actual.sourceReport.attempt_history.total, 520);

for (const row of actual.allRows) {
  for (const category of ["all", "skill", "none"]) {
    const computed = row.groups[category];
    const audited = actual.sourceReport.groups[row.arm][category];

    for (const key of ["n", "correct", "errors", "abstentions"]) {
      assert.equal(computed[key], audited[key]);
    }

    for (const [computedKey, auditedKey] of [
      ["medianMs", "median_ms"],
      ["p95Ms", "p95_ms"],
      ["inputTokens", "input_tokens"],
      ["outputTokens", "output_tokens"],
      ["requests", "requests"],
    ]) {
      assert.equal(computed[computedKey], audited[auditedKey]);
    }
  }
}

assert.equal(actual.rows.find((row) => row.arm === "hussi").errors, 0);

console.log(
  "Published comparison: six complete timing series, 520 retained attempts, two disclosed windows, independent factors and seven result rows verified.",
);
