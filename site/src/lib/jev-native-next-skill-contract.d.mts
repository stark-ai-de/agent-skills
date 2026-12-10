export interface NativeObservation {
  case_id: string;
  rep: number;
  category: "skill" | "none";
  selector_ms: number;
  preparation_ms: number;
  model_turn_ms: number;
  status: string;
  selected_codes: string[];
  allowed_codes: string[];
  forbidden_codes: string[];
  correct: boolean;
  error: string | null;
  timed_out: boolean;
  invariant_violations: string[];
}

interface NativeSummary extends Record<string, number> {
  n: number;
  completed: number;
  missing: number;
  correct: number;
  errors: number;
  timeouts: number;
  timed_observations: number;
  missing_timing: number;
  median_ms: number;
  p95_ms: number;
}

export interface NativeNextSkillReport {
  schema: string;
  comparison: Record<"freeze_sha256" | "tasks_sha256" | "catalog_sha256", string> & {
    study_id: string;
    source_sha256: Record<string, string>;
  };
  model: { requested: string; reasoning: string; resolved: string | null };
  selection_profile: string;
  additional_work: string;
  statistics: { p95: string };
  measurement?: {
    started_at: string;
    completed_at: string;
    separate_measurement_window: boolean;
    timing_scope: string;
    deadline_seconds: number;
    harness_retries: number;
    warmup: number;
    fallbacks: number;
    jev_api_calls: number;
  };
  provenance: Record<string, string>;
  audit: Record<string, boolean>;
  counting: { planned: number; completed: number; missing: number };
  observations: NativeObservation[];
  groups: Record<"all" | "skill" | "none", NativeSummary>;
  provider_prefix_cache_observations?: number;
}
