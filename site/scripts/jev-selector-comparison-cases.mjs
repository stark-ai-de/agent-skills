import assert from "node:assert/strict";
import { selectorComparison } from "../src/lib/jev-selector-comparison.mjs";
import { fixture, hash, result } from "./jev-selector-comparison-fixture.mjs";

const rejects = function rejects(change) {
  const copy = structuredClone(fixture);
  change(copy);
  assert.throws(() => selectorComparison(copy), /Jev selector comparison:/u);
  negative += 1;
};

const offsetWindow = structuredClone(fixture);

Object.assign(offsetWindow.observations[0], {
  started_at: "2026-09-26T13:00:00+02:00",
  completed_at: "2026-09-26T13:00:01+02:00",
});

Object.assign(offsetWindow.observations[1], {
  started_at: "2026-09-26T11:30:00-02:00",
  completed_at: "2026-09-26T11:30:01-02:00",
});

assert.deepEqual(selectorComparison(offsetWindow).window, {
  started_at: offsetWindow.observations[0].started_at,
  completed_at: offsetWindow.observations[1].completed_at,
});

let negative = 0;

rejects((x) => x.observations.pop());

rejects((x) => {
  const [, duplicate] = x.observations;

  x.observations[0] = duplicate;
});

rejects((x) => (x.observations[0].error = "timeout"));

rejects((x) => (x.observations[0].selector_ms = null));

rejects((x) => (x.observations[0].selector_ms = Number.NaN));

rejects((x) => (x.observations[0].selector_ms = 0));

rejects((x) => (x.observations[0].correct = false));

rejects((x) => (x.observations[0].selected_ids = ["wrong"]));

rejects((x) => (x.observations[0].status = "abstained"));

rejects((x) => (x.observations[0].raw_sha256 = "missing"));

rejects((x) => (x.observations[0].input_tokens = undefined));

rejects((x) => (x.observations[0].requests = -1));

rejects((x) => (x.observations[0].rep = 2));

rejects((x) => (x.observations[0].completed_at = "yesterday"));

rejects((x) => (x.protocol.native_reasoning = "medium"));

rejects((x) => (x.protocol.catalog_size = 64));

rejects((x) => (x.protocol.concurrent_jev_calls = 2));

rejects((x) => (x.protocol.harness_retries = 1));

rejects((x) => (x.audit.independent = false));

rejects((x) => (x.audit.protocol_compliance = false));

rejects((x) => delete x.audit.protocol_compliance);

rejects((x) => (x.selectors[0].requested_model = "gpt-6-luna"));

rejects((x) => (x.selectors[0].resolved_model = undefined));

rejects((x) => (x.selectors[0].features[0].status = "supported"));

rejects((x) => (x.selectors[1].features = x.selectors[1].features.toReversed()));

const incomplete = structuredClone(fixture);

const incompleteRows = incomplete.observations
  .filter((row) => row.arm === "suggester")
  .slice(0, 24);

for (const row of incompleteRows) {
  Object.assign(row, {
    status: "error",
    selected_ids: [],
    correct: false,
    error: "too_many_batch_candidates; narrow catalog",
  });
}

const incompleteResult = selectorComparison(incomplete);

assert.equal(incompleteResult.rows.length, 6);

assert.equal(incompleteResult.excludedRows.length, 1);

const [excluded] = incompleteResult.excludedRows;

assert.equal(excluded.arm, "suggester");

assert.equal(excluded.errors, 24);

assert.equal(excluded.factor, null);

assert.equal(excluded.medianSeconds, null);

assert.equal(excluded.p95Seconds, null);

assert.equal(excluded.groups.skill.medianMs, null);

assert.match(excluded.exclusionReason, /24 of 64/u);

incompleteRows[0].selector_ms = null;

assert.doesNotThrow(() => selectorComparison(incomplete));

incompleteRows[0].error = "timeout";

assert.throws(() => selectorComparison(incomplete), /Jev selector comparison:/u);

const imperfect = structuredClone(fixture);

imperfect.observations[0].selected_ids = ["incorrect-fixture-skill"];

imperfect.observations[0].correct = false;

imperfect.observations[2].status = "abstained";

imperfect.observations[2].selected_ids = [];

imperfect.observations[2].correct = false;

const weaker = selectorComparison(imperfect).rows.find((row) => row.arm === "jev");

assert.equal(weaker.correct, 46);

assert.equal(weaker.abstentions, 1);

assert.equal(weaker.medianSeconds, result.rows[0].medianSeconds);

const slower = structuredClone(fixture);

for (const row of slower.observations.filter((entry) => entry.arm === "jev")) {
  row.selector_ms *= 10;
}

const slowerResult = selectorComparison(slower);

assert.notEqual(slowerResult.rows[0].arm, "jev");

assert.ok(slowerResult.rows.find((row) => row.arm === "jev").factor < 1);

assert.equal(
  slowerResult.rows.find((row) => row.arm === "jev").speedLabel,
  "Native selects faster",
);

const repaired = structuredClone(fixture);

Object.assign(repaired.audit, {
  qualification: "qualified_with_disclosed_deviations",
  protocol_compliance: false,
  repair_protocol_compliance: true,
  deviations_reviewed: true,
});

Object.assign(repaired.provenance, { repair_freeze_sha256: hash, source_audit_sha256: hash });

repaired.deviations = [
  "original_quota_stop_missed",
  "original_cli_identity_unrecorded",
  "separate_repair_window",
].map((code) => ({ code, detail: "Synthetic disclosure", evidence_sha256: hash }));

repaired.attempt_history = {
  total: 520,
  selected: 448,
  superseded: 72,
  original_errors: 96,
  repair_errors: 0,
};

repaired.measurement_windows = [
  {
    id: "original",
    attempts: 448,
    started_at: "2026-09-26T12:00:00Z",
    completed_at: "2026-09-26T12:00:01Z",
  },
  {
    id: "repair",
    attempts: 72,
    started_at: "2026-09-26T18:00:00Z",
    completed_at: "2026-09-26T18:00:01Z",
  },
];

let repairedNative = 0;

for (const row of repaired.observations) {
  const replaced = row.arm === "lomesh" || (row.arm === "native" && repairedNative < 8);

  if (row.arm === "native") {
    repairedNative += 1;
  }

  row.window_id = replaced ? "repair" : "original";

  if (replaced) {
    row.started_at = repaired.measurement_windows[1].started_at;
    row.completed_at = repaired.measurement_windows[1].completed_at;
  }
}

assert.equal(selectorComparison(repaired).repaired, true);

for (const change of [
  (x) => (x.audit.protocol_compliance = true),
  (x) => (x.audit.repair_protocol_compliance = false),
  (x) => (x.audit.deviations_reviewed = false),
  (x) => x.deviations.pop(),
  (x) => (x.deviations[0].evidence_sha256 = "missing"),
  (x) => (x.attempt_history.total = 448),
  (x) => (x.attempt_history.repair_errors = 1),
  (x) => (x.measurement_windows[1].attempts = 71),
  (x) => (x.observations[0].window_id = "repair"),
  (x) => (x.observations.find((r) => r.arm === "lomesh").window_id = "original"),
]) {
  const copy = structuredClone(repaired);
  change(copy);
  assert.throws(() => selectorComparison(copy), /Jev selector comparison:/u);
  negative += 1;
}

console.log(
  `Seven-selector admission: 448 synthetic rows; ${negative} rejection checks and valid imperfect outcomes pass.`,
);
