import Ajv2020 from "ajv/dist/2020.js";

/** @typedef {{id:string, category:string, allowed_ids:string[], forbidden_ids:string[]}} Task */
/** @typedef {{label:string, value:string, status:string, evidence_url?:string}} Feature */
/** @typedef {{arm:string, label:string, info:string, requested_model:string, resolved_model:string|null, revision?:string, sourceUrl?:string, features:Feature[]}} Selector */
/** @typedef {{arm:string, case_id:string, category:string, rep:number, status:string, selected_ids:string[], correct:boolean, error:string|null, selector_ms:number|null, raw_sha256:string, input_tokens:number|null, output_tokens:number|null, requests:number|null, started_at:string, completed_at:string, window_id?:string}} Observation */
/** @typedef {{id:string, attempts:number, started_at:string, completed_at:string}} Window */
/** @typedef {{code:string, detail:string, evidence_sha256:string}} Deviation */
/** @typedef {{total:number, selected:number, superseded:number, original_errors:number, repair_errors:number}} AttemptHistory */
/** @typedef {{passed:boolean, independent:boolean, source_equivalence:boolean, raw_reconstruction:boolean, protocol_compliance:boolean, qualification?:string, deviations_reviewed?:boolean, repair_protocol_compliance?:boolean, skill_speed_factor_vs_native?:Record<string, number>}} Audit */
/** @typedef {{catalog_size:number, skill_tasks:number, none_tasks:number, repetitions:number, native_model:string, native_reasoning:string, harness_retries:number, warmups:number, decision_cache:boolean, concurrent_jev_calls:number,p95:string,timing_scope:string}} Protocol */
/** @typedef {{catalog_sha256:string,tasks_sha256:string,freeze_sha256:string,raw_manifest_sha256:string,audit_sha256:string,repair_freeze_sha256?:string,source_audit_sha256?:string,jev_runtime_sha256?:Record<string,string>}} Provenance */
/** @typedef {{schema:string, protocol:Protocol, audit:Audit, provenance:Provenance, cases:Task[], selectors:Selector[], observations:Observation[], deviations?:Deviation[], attempt_history?:AttemptHistory, measurement_windows?:Window[]}} SelectorReport */

/** @param {Record<string, object>} required - All required properties.
 * @param {Record<string, object>} [optional] - Optional properties.
 */
const record = (required, optional = {}) => ({
  type: "object",
  properties: { ...required, ...optional },
  required: Object.keys(required),
});

/** @param {object} items - Schema for one item. */
const list = (items) => ({ type: "array", items });

const text = { type: "string" };

const number = { type: "number" };

const integer = { type: "integer" };

const boolean = { type: "boolean" };

const nullableNumber = { ...number, nullable: true };

const nullableText = { ...text, nullable: true };

const task = record({
  id: text,
  category: text,
  allowed_ids: list(text),
  forbidden_ids: list(text),
});

const feature = record({ label: text, value: text, status: text }, { evidence_url: text });

const selector = record(
  {
    arm: text,
    label: text,
    info: text,
    requested_model: text,
    resolved_model: nullableText,
    features: list(feature),
  },
  { revision: text, sourceUrl: text },
);

const observation = record(
  {
    arm: text,
    case_id: text,
    category: text,
    rep: integer,
    status: text,
    selected_ids: list(text),
    correct: boolean,
    error: nullableText,
    selector_ms: nullableNumber,
    raw_sha256: text,
    input_tokens: nullableNumber,
    output_tokens: nullableNumber,
    requests: nullableNumber,
    started_at: text,
    completed_at: text,
  },
  { window_id: text },
);

const audit = record(
  {
    passed: boolean,
    independent: boolean,
    source_equivalence: boolean,
    raw_reconstruction: boolean,
    protocol_compliance: boolean,
  },
  {
    qualification: text,
    deviations_reviewed: boolean,
    repair_protocol_compliance: boolean,
    skill_speed_factor_vs_native: { type: "object", additionalProperties: number },
  },
);

const provenance = record(
  {
    catalog_sha256: text,
    tasks_sha256: text,
    freeze_sha256: text,
    raw_manifest_sha256: text,
    audit_sha256: text,
  },
  {
    repair_freeze_sha256: text,
    source_audit_sha256: text,
    jev_runtime_sha256: { type: "object", additionalProperties: text },
  },
);

const protocol = record({
  catalog_size: integer,
  skill_tasks: integer,
  none_tasks: integer,
  repetitions: integer,
  native_model: text,
  native_reasoning: text,
  harness_retries: integer,
  warmups: integer,
  decision_cache: boolean,
  concurrent_jev_calls: integer,
  p95: text,
  timing_scope: text,
});

const schemaId = "jev-selector-comparison/v1";

/** @type {import("ajv").Schema} */
const schema = record(
  {
    schema: { const: schemaId },
    protocol,
    audit,
    provenance,
    cases: list(task),
    selectors: list(selector),
    observations: list(observation),
  },
  {
    deviations: list(record({ code: text, detail: text, evidence_sha256: text })),
    attempt_history: record({
      total: integer,
      selected: integer,
      superseded: integer,
      original_errors: integer,
      repair_errors: integer,
    }),
    measurement_windows: list(
      record({ id: text, attempts: integer, started_at: text, completed_at: text }),
    ),
  },
);

export { schemaId as SELECTOR_SCHEMA };

/** @type {import("ajv").ValidateFunction<SelectorReport>} */
const isSelectorReport = new Ajv2020().compile(schema);

/** @param {unknown} input - Untrusted JSON before checking study semantics. */
export const parseSelectorReport = (input) => {
  if (!isSelectorReport(input)) {
    const [issue] = isSelectorReport.errors ?? [];

    throw new Error(
      `Jev selector comparison: invalid report shape at ${issue?.instancePath || "/"}`,
    );
  }

  return input;
};
