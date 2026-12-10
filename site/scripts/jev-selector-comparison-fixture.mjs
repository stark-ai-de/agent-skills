// Synthetic in-memory fixtures only. These numbers are never public measurements.
import assert from "node:assert/strict";
import { selectorComparison, selectorArms } from "../src/lib/jev-selector-comparison.mjs";
import { SELECTOR_SCHEMA } from "../src/lib/jev-selector-schema.mjs";

export const hash = "a".repeat(64);

const cases = Array.from({ length: 32 }, (_, i) => ({
  id: `test-${i}`,
  category: i < 24 ? "skill" : "none",
  allowed_ids: i < 24 ? [`fixture-skill-${i}`] : [],
  forbidden_ids: [],
}));

export const fixture = {
  schema: SELECTOR_SCHEMA,
  protocol: {
    catalog_size: 132,
    skill_tasks: 24,
    none_tasks: 8,
    repetitions: 2,
    native_model: "gpt-6-luna",
    native_reasoning: "low",
    harness_retries: 0,
    warmups: 0,
    decision_cache: false,
    concurrent_jev_calls: 1,
    p95: "nearest_rank",
    timing_scope: "full_selection_without_process_startup",
  },
  audit: {
    passed: true,
    independent: true,
    source_equivalence: true,
    raw_reconstruction: true,
    protocol_compliance: true,
  },
  provenance: Object.fromEntries(
    ["catalog_sha256", "tasks_sha256", "freeze_sha256", "raw_manifest_sha256", "audit_sha256"].map(
      (k) => [k, hash],
    ),
  ),
  cases,
  selectors: selectorArms.map((arm) => ({
    arm,
    label: arm,
    info: "Synthetic test",
    requested_model: arm === "native" ? "gpt-6-luna" : "jev-latest",
    resolved_model: null,
    revision: "a".repeat(40),
    sourceUrl: "https://github.com/example/fixture",
    features: Array.from({ length: 5 }, (_, i) => ({
      label: `Feature ${i}`,
      value: "Not checked",
      status: "neutral",
    })),
  })),
  observations: selectorArms.flatMap((arm, a) =>
    cases.flatMap((task, i) =>
      [0, 1].map((rep) => ({
        arm,
        case_id: task.id,
        category: task.category,
        rep,
        status: task.category === "skill" ? "selected" : "none",
        selected_ids: task.allowed_ids,
        correct: true,
        error: null,
        selector_ms: 100 + a * 80 + i + rep * 0.125,
        raw_sha256: hash,
        input_tokens: arm === "native" ? null : 10 + a,
        output_tokens: 1,
        requests: arm === "native" ? null : 1,
        started_at: "2026-09-26T12:00:00Z",
        completed_at: "2026-09-26T12:00:01Z",
      })),
    ),
  ),
};

export const result = selectorComparison(fixture);

assert.equal(result.rows.length, 6);

assert.equal(result.allRows.length, 7);

assert.equal(result.displayedObservations, 384);

assert.equal(result.measuredObservations, 448);

assert.equal(result.defaultId, "jev_session");

const native = result.rows.find((row) => row.arm === "native");

for (const row of result.rows) {
  assert.equal(row.observations, 48);
  assert.equal(row.noneObservations, 16);

  if (row.arm !== "native") {
    assert.equal(row.factor, native.groups.skill.medianMs / row.groups.skill.medianMs);
  }
}

assert.equal(native.groups.skill.inputTokens, null);

assert.equal(native.groups.all.requests, null);

assert.equal(result.rows[0].groups.skill.medianMs, 111.5625);

assert.equal(result.rows[0].groups.skill.p95Ms, 122.125);
