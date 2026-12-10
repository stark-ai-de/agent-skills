type SourceDigests = Record<string, string>;

interface SourceIdentity {
  next_skill: SourceDigests;
  baseline: SourceDigests;
}

interface ComparisonTotals {
  planned_executions: number;
  completed_executions: number;
  missing_executions: number;
  recorded_api_attempts: number;
}

interface Counted {
  passed: number;
  total: number;
}

interface SelectionGroup {
  n: number;
  completed: number;
  missing: number;
  correct: number;
  errors: number;
  usage_coverage: {
    completed_selections: number;
    fully_reported_selections: number;
    selections_with_missing_usage: number;
    requests_missing_usage: number;
    request_count: number;
    requests_with_usage: number;
  };
  input_tokens_per_fully_reported_selection: { n: number; median: number; total: number };
  input_tokens_for_all_completed_selections: number;
  input_tokens_for_all_scheduled_selections: number;
  selection_latency_ms: { n: number; median: number; p95: number };
}

interface NextSkillObservation {
  arm: string;
  category: "skill" | "none";
  rep: number;
  case_id: string;
  correct: boolean;
  error: string | null;
  input_tokens: number;
  selector_ms: number;
  request_count: number;
  requests_missing_usage: number;
  requests_with_usage: number;
  reported_input_tokens_partial_sum: number;
  status: string;
  mode: string;
}

export interface NextSkillStudy extends ComparisonTotals {
  study_id: string;
  role: string;
  comparison_valid: boolean;
  gate: {
    passed: boolean;
    kind: string;
    quality_floor_passed: boolean;
    all_usage_known: boolean;
    median_and_total_token_wins: Record<string, boolean>;
  };
  all_recorded_invariants_passed: boolean;
  halt_reason: string | null;
  observations: NextSkillObservation[];
  groups: Record<"all" | "skill" | "none", Record<string, SelectionGroup>>;
  requested_model: string;
  response_reported_models: Record<string, number>;
  arm_selection_profile: Record<string, string>;
  arm_request_caps: Record<string, number>;
  catalog_records: number;
  provenance: {
    catalog_sha256: string;
    tasks_sha256: string;
    source_sha256: SourceIdentity;
    binding_sha256: string;
    freeze_sha256: string;
    hussi_revision: string;
  };
  window: { started_at: string; summary_written_at: string };
}

export interface NextSkillReport {
  schema: string;
  profile: string;
  included_gates_passed: boolean;
  final_qualification_passed: boolean;
  studies: NextSkillStudy[];
  binding_sha256: string;
  general_unchanged_path_parity: {
    schema: string;
    passed: boolean;
    evidence_kind: string;
    network_calls: number;
    credential_reads: number;
    new_live_observations: number;
    candidate_source_sha256: SourceDigests;
    baseline_source_sha256: SourceDigests;
    initial_payload_checks: Counted;
    replay_observations: Counted & {
      preserved_baseline_wrong: number;
      preserved_baseline_errors: number;
    };
    fixture_checks: Counted;
    replayed_requests_per_implementation: number;
  };
  counting: ComparisonTotals;
  supplementary_offline_evidence?: { known_inherited_limitation?: { summary?: string } };
}
