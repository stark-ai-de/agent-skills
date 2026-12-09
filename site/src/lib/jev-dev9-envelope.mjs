import { requireEvidence } from "./jev-dev9-contract.mjs";

const checkSchema = function checkSchema(evidence) {
  requireEvidence(evidence?.schema === "jev-native-dev9-evidence/v1", "unsupported schema");
};

const checkModel = function checkModel(evidence) {
  requireEvidence(
    evidence.stage === "dev9" &&
      evidence.requested?.model === "gpt-6-luna" &&
      evidence.requested?.reasoning_effort === "low" &&
      evidence.resolved_backend_model === null,
    "model request or unreported backend identity changed",
  );
};

const checkExecution = function checkExecution(evidence) {
  requireEvidence(
    evidence.execution?.client === "Codex Native CLI" &&
      evidence.execution.codex_cli_version === "codex-cli 0.157.0" &&
      evidence.execution.planned_dev9_observations === 9 &&
      evidence.execution.completed_model_turns === 9 &&
      evidence.execution.turns_with_reported_usage === 9 &&
      evidence.execution.errors === 0,
    "execution accounting changed",
  );
};

const checkCampaign = function checkCampaign(evidence) {
  requireEvidence(
    evidence.campaign?.planned_live_observations === 329 &&
      evidence.campaign.attempted_live_observations === 9 &&
      evidence.campaign.remaining_not_run === 320 &&
      evidence.campaign.stop_reason === "dev9_quality_gate_failed" &&
      evidence.campaign.matched_cohort_started === false &&
      evidence.campaign.confirmation_cohort_started === false,
    "campaign stop accounting changed",
  );
};

const checkGate = function checkGate(evidence) {
  requireEvidence(
    evidence.quality_gate?.passed === false &&
      evidence.quality_gate.required_correct === 9 &&
      evidence.quality_gate.actual_correct === 8 &&
      evidence.inputs_previously_used === true &&
      evidence.comparison_claim === "none",
    "gate or scope disclosure changed",
  );
};

const checkDigests = function checkDigests(evidence) {
  requireEvidence(
    /^[a-f0-9]{64}$/u.test(evidence.source_integrity?.independent_audit_sha256 ?? "") &&
      /^[a-f0-9]{64}$/u.test(evidence.source_integrity?.protocol_sha256 ?? ""),
    "source digests are missing",
  );
};

export const validateDev9Envelope = function validateDev9Envelope(evidence) {
  checkSchema(evidence);
  checkModel(evidence);
  checkExecution(evidence);
  checkCampaign(evidence);
  checkGate(evidence);
  checkDigests(evidence);
};
