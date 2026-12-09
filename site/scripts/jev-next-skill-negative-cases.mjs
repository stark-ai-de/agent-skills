import assert from "node:assert/strict";
import { nextSkillComparison } from "../src/lib/jev-next-skill-benchmarks.mjs";
import { report } from "./jev-next-skill-positive-cases.mjs";

const matched = (r) => r.studies.find((study) => study.study_id === "next-skill-matched48");
const hidden = (r) => r.studies.find((study) => study.study_id === "next-skill-hidden32");

const ourSkill = (r) =>
  matched(r).observations.find((row) => row.arm === "jev_next_skill" && row.category === "skill");

let negativeCases = 0;

const rejects = function rejects(change, reason, expected = /Jev next-skill comparison:/u) {
  const mutated = structuredClone(report);
  change(mutated);
  assert.throws(() => nextSkillComparison(mutated), expected, reason);
  negativeCases += 1;
};

const syncTokens = function syncTokens(study) {
  for (const [category, arms] of Object.entries(study.groups)) {
    for (const [arm, group] of Object.entries(arms)) {
      const values = study.observations
        .filter((row) => row.arm === arm && (category === "all" || row.category === category))
        .map((row) => row.input_tokens)
        .toSorted((left, right) => left - right);

      const total = values.reduce((n, value) => n + value, 0);
      group.input_tokens_per_fully_reported_selection.median =
        values.length % 2
          ? values[Math.floor(values.length / 2)]
          : (values[values.length / 2 - 1] + values[values.length / 2]) / 2;
      group.input_tokens_per_fully_reported_selection.total = total;
      group.input_tokens_for_all_completed_selections = total;
      group.input_tokens_for_all_scheduled_selections = total;
    }
  }
};

rejects((r) => {
  r.final_qualification_passed = false;
}, "Do not publish a matched-only pass");

rejects((r) => {
  r.included_gates_passed = false;
}, "Honor failed included evidence");

rejects((r) => {
  r.studies = [matched(r)];
}, "Require hidden confirmation and separate development");

rejects((r) => {
  r.studies.push(structuredClone(matched(r)));
}, "Do not duplicate a favorable cohort");

rejects((r) => {
  hidden(r).gate.passed = false;
}, "Keep confirmation's own gate");

rejects((r) => {
  hidden(r).missing_executions = 1;
}, "Do not omit missing observations");

rejects((r) => {
  ourSkill(r).correct = false;
}, "Do not trade correctness for token savings");

rejects((r) => {
  ourSkill(r).status = "selected";
}, "Keep the explicitly partial next-skill result");

rejects((r) => {
  ourSkill(r).mode = "SINGLE";
}, "Do not silently reinterpret general output");

rejects((r) => {
  ourSkill(r).input_tokens = null;
}, "Unknown provider usage is not zero");

rejects((r) => {
  ourSkill(r).requests_missing_usage = 1;
}, "Keep all call usage");

rejects((r) => {
  ourSkill(r).request_count = 2;
}, "Enforce the measured one-call contract");

rejects((r) => {
  ourSkill(r).reported_input_tokens_partial_sum += 1;
}, "Reported usage must reconcile");

rejects((r) => {
  matched(r).groups.skill.jev_next_skill.input_tokens_per_fully_reported_selection.median -= 100;
}, "Recompute medians from observations");

rejects((r) => {
  matched(r).groups.skill.jev_next_skill.input_tokens_for_all_scheduled_selections -= 100;
}, "Do not replace aggregate total with a favorable subtotal");

rejects(
  (r) => {
    const row = ourSkill(r);
    row.input_tokens += 200_000;
    row.reported_input_tokens_partial_sum = row.input_tokens;
    syncTokens(matched(r));
  },
  "A median win cannot hide a total loss",
  /no median and total token win/u,
);

rejects((r) => {
  matched(r).groups.skill.jev_next_skill.selection_latency_ms.median -= 100;
}, "Latency remains an independent measured quantity");

rejects((r) => {
  matched(r).observations[1] = structuredClone(matched(r).observations[0]);
}, "Reject duplicated task/arm observations");

rejects((r) => {
  hidden(r).arm_selection_profile.jev_next_skill = "general";
}, "Do not combine profiles");

rejects((r) => {
  hidden(r).arm_request_caps.jev_next_skill = 3;
}, "Do not combine different request limits");

rejects((r) => {
  hidden(r).catalog_records = 718;
}, "Do not extend the catalog claim");

rejects((r) => {
  hidden(r).provenance.catalog_sha256 = "0".repeat(64);
}, "Use the same catalog");

rejects((r) => {
  hidden(r).response_reported_models = { "other-model": 192 };
}, "Do not switch the provider model");

rejects((r) => {
  hidden(r).provenance.source_sha256.next_skill["jev_advisor.py"] = "0".repeat(64);
}, "Bind both cohorts to one implementation");

rejects((r) => {
  hidden(r).window.started_at = matched(r).window.started_at;
}, "Hold confirmation until matched completion");

rejects((r) => {
  r.general_unchanged_path_parity.passed = false;
}, "Preserve the general-path regression guard");

rejects((r) => {
  r.general_unchanged_path_parity.candidate_source_sha256["jev_session.py"] = "0".repeat(64);
}, "Replay must cover the live candidate");

rejects((r) => {
  r.general_unchanged_path_parity.new_live_observations = 232;
}, "Offline replay is not a live cohort");

rejects((r) => {
  r.counting.completed_executions += 232;
}, "Do not count replay as live executions");

rejects((r) => {
  hidden(r).provenance.hussi_revision = "0".repeat(40);
}, "Keep one pinned Hussi source");

console.log(
  `Next-skill comparison: two audited cohorts, recorded source identities and current-runtime disclosure, complete accounting and ${negativeCases} negative contract cases passed.`,
);
