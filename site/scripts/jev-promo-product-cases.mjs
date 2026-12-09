import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { promoComparison, visibleVariantIds } from "../src/lib/jev-promo-comparison.mjs";
import { report, fixture, faster } from "./jev-promo-native-fixtures.mjs";

// The public product chart has three choices; the complete results retain the control.
const three = promoComparison(report, fixture);
const nativeWins = promoComparison(report, faster);

assert.ok(
  nativeWins.rows
    .filter((row) => row.id !== "native")
    .every((row) => row.factor < 1 && row.speedLabel === "Native selects faster"),
);

assert.ok(
  three.rows
    .filter((row) => row.id !== "native")
    .every((row) => row.factor > 1 && row.speedLabel === "Faster skill selection"),
);

assert.deepEqual(visibleVariantIds, ["jev_session", "hussi_original", "native"]);

assert.equal(three.rows.length, 3);

assert.deepEqual(three.excludedRows, [], "Error-free public arms remain eligible");

assert.equal(three.allRows.length, 4);

assert.deepEqual(
  three.rows,
  three.allRows.filter((row) => row.id !== "hussi_control"),
);

assert.equal(three.completedNativeExecutions, 64);

assert.equal(three.displayedObservations, 192);

assert.equal(three.hussiFactor.toFixed(2), "1.78");

assert.equal(three.inputSaving.toFixed(1), "6.3");

assert.ok(three.rows.every((row) => row.observations === 48 && row.features.length === 5));

export const ours = three.rows.find((row) => row.id === "jev_session");
export const hussi = three.rows.find((row) => row.id === "hussi_original");
const experiment = three.allRows.find((row) => row.id === "hussi_control");

assert.ok(experiment.experimental);

assert.ok(experiment.medianSeconds < ours.medianSeconds);

assert.deepEqual(experiment.features, []);

for (const row of three.rows) {
  assert.deepEqual(
    row.features.map((item) => item.label),
    ours.features.map((item) => item.label),
  );
}

assert.ok(ours.features.every((item) => item.status === "supported"));

assert.deepEqual(
  hussi.features.map((item) => item.status),
  ["supported", "supported", "unsupported", "unsupported", "supported"],
);
// Tie the advertised task-text allowance to the actual runtime, not a marketing target.

const advisor = readFileSync(
  new URL(
    "../../skills/skill-maintenance/jev-capability-advisor/scripts/jev_advisor.py",
    import.meta.url,
  ),
  "utf-8",
);

const taskLimit = Number(
  advisor.match(/^MAX_QUERY_CHARS = (?<limit>[\d_]+)$/mu).groups.limit.replaceAll("_", ""),
);

assert.equal(taskLimit, 16_000);

assert.ok(ours.features[2].value.includes(taskLimit.toLocaleString("en-US")));

assert.ok(hussi.features[2].value.includes("600"));

assert.equal(three.rows.find((row) => row.id === "hussi_original").correct, 46);

assert.equal(
  three.rows.find((row) => row.id === "jev_session").sourcePath,
  "skills/skill-maintenance/jev-capability-advisor/SKILL.md",
);

assert.throws(() => promoComparison(report, null), /missing or unsupported/u);

console.log(
  "Promo presentation: three public choices, complete control disclosure, invariant factors/samples and features passed.",
);
