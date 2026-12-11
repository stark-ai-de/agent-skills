import { redactLocalOutput as redact } from "./diagnostic-redaction.mjs";
import path from "node:path";

const readinessArgs = function readinessArgs(args, skillRoot) {
  return [
    path.join(skillRoot, "scripts/check-skillopt-readiness.mjs"),
    "--skill",
    args.skill,
    "--mode",
    args.mode,
    "--run-profile",
    args.runProfile,
    "--python-manager",
    args.pythonManager,
    "--python",
    args.python,
  ];
};

const pinBlockers = function pinBlockers(modelPins = {}) {
  const environments = new Set();

  for (const pin of Object.values(modelPins)) {
    if (pin.status === "env_missing" && pin.env) {
      environments.add(pin.env);
    }
  }

  return [...environments];
};

const probeStatus = function probeStatus(mode, probe) {
  if (!mode.includes("codex")) {
    return "not required";
  }

  if (!probe?.ok) {
    return "not run during dry-run; ask before running the login probe";
  }

  return probe.cached ? "passed using existing ignored readiness diagnostics" : "passed";
};

const statusFields = function statusFields(readiness) {
  return {
    setup_readiness: readiness.setupReadiness || (readiness.safe_to_setup ? "ready" : "blocked"),
    setup_blockers: readiness.setupBlockers || [],
    training_readiness: readiness.trainingReadiness || (readiness.ok ? "ready" : "blocked"),
    training_blockers: readiness.trainingBlockers || readiness.missing || [],
  };
};

const describeContext = function describeContext(readiness, mode, proofBlockers) {
  const benchmark = readiness.benchmarkQuality;

  const needsProvider =
    mode !== "codex-cli-all" &&
    proofBlockers.some((blocker) => blocker.includes("provider-backed optimizer credentials"));

  return {
    target_maturity: readiness.maturity,
    target_path: readiness.skill_path,
    data_floor: benchmark?.officialFloorMet ? "official floor met" : "official floor not met",
    benchmark_classification: benchmark?.classification,
    dataset_counts: readiness.datasetCounts,
    model_pin_blockers: pinBlockers(readiness.modelPins || {}),
    codex_probe: probeStatus(mode, readiness.codex?.probe),
    provider_free_alternative: needsProvider
      ? "choose codex-cli-all for provider-free exploratory setup through Codex CLI login"
      : null,
  };
};

export const readinessSummary = function readinessSummary(args, { skillRoot, commandResult }) {
  const commandArgs = [...readinessArgs(args, skillRoot), "--no-codex-probe", "--json"];
  const result = commandResult(process.execPath, commandArgs, { timeout: 300_000 });

  if (!result.stdout) {
    return {
      available: false,
      error: redact(result.stderr || "Readiness check produced no output"),
    };
  }

  try {
    const readiness = JSON.parse(result.stdout);
    const proofBlockers = readiness.proofBlockers || [];

    return {
      available: true,
      ...statusFields(readiness),
      proof_status: readiness.proofStatus,
      proof_blockers: proofBlockers,
      ...describeContext(readiness, args.mode, proofBlockers),
      skillopt_commit: readiness.skillopt?.commit || null,
      ...Object.fromEntries(
        [
          ["visual_artifact_readiness", readiness.visualArtifactReadiness],
          ["adapter_manifest", readiness.adapterManifestCheck],
        ].map(([key, value]) => [key, value || null]),
      ),
      warnings: readiness.warnings || [],
    };
  } catch (error) {
    return {
      available: false,
      error: redact(`Readiness JSON could not be parsed: ${error.message}`),
    };
  }
};

const strictFailure = function strictFailure(result, parsed) {
  return parsed?.trainingBlockers?.length
    ? parsed.trainingBlockers.join("; ")
    : result.stderr || result.stdout || "strict readiness failed";
};

export const strictTrainingReadiness = function strictTrainingReadiness(
  args,
  { skillRoot, commandResult },
) {
  const probe =
    args.probeCodex && args.mode.includes("codex") ? "--codex-probe" : "--no-codex-probe";

  const commandArgs = [
    ...readinessArgs(args, skillRoot),
    "--strict-training-ready",
    "--json",
    probe,
  ];

  const result = commandResult(process.execPath, commandArgs, { timeout: 300_000 });
  let parsed = null;

  try {
    parsed = result.stdout ? JSON.parse(result.stdout) : null;
  } catch {
    // The raw output is redacted by commandResult.
  }

  if (!result.ok) {
    throw new Error(`Strict training readiness failed: ${strictFailure(result, parsed)}`);
  }

  return parsed;
};
