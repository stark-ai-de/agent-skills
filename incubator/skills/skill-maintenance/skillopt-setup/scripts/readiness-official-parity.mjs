import { EXPLORATORY_MIN, OFFICIAL_RECOMMENDED } from "./readiness-benchmark.mjs";

export const CODEX_CLI_BYPASSES = Object.freeze([
  "provider-backed target rollout",
  "provider-backed semantic judging",
  "provider-backed reflection",
  "provider-backed patch aggregation",
  "provider-backed patch ranking",
  "provider-backed slow update (keep optimizer.use_slow_update disabled in codex-cli-all)",
  "provider-backed meta skill (keep optimizer.use_meta_skill disabled in codex-cli-all)",
]);

export const requiredModelPinNames = function requiredModelPinNames(mode, configInfo) {
  if (mode === "native-provider") {
    return ["optimizer", "target"];
  }

  if (mode === "hybrid-codex-target") {
    return ["optimizer", "target", "codex_cli_judge_model"];
  }

  if (configInfo.values.judge_backend === "codex_cli") {
    return ["target", "codex_cli_judge_model", "codex_cli_reflection_model"];
  }

  return [];
};

export const semanticJudgeReadiness = function semanticJudgeReadiness(args, configInfo) {
  const runProfile = args.mode === "codex-cli-all" ? "exploratory" : args.runProfile;

  const backend = String(configInfo.values.judge_backend || "heuristic")
    .trim()
    .toLowerCase();

  const officialParityRequired = runProfile === "official-parity";
  const supported = ["provider", "codex_cli"].includes(backend);

  const blockers =
    officialParityRequired && !supported
      ? [
          `official-parity runs require semantic judge_backend=provider or codex_cli; ${backend || "heuristic"} does not provide semantic judging`,
        ]
      : [];

  let status = supported ? "ready" : "exploratory_only";

  if (blockers.length) {
    status = "blocked";
  }

  return {
    status,
    backend,
    officialParityRequired,
    blockers,
  };
};

const belowSplitFloor = function belowSplitFloor(split, floor) {
  return split.val < floor.val || split.test < floor.test;
};

const collectDatasetGaps = function collectDatasetGaps(
  { quality, datasetCounts, official },
  report,
) {
  const { gaps, proofBlockers } = report;
  const split = quality.splitCounts;
  const activePositiveCases = quality.activePositiveCases ?? datasetCounts.eval_positive;

  if (activePositiveCases < EXPLORATORY_MIN.positive) {
    gaps.push(
      `only ${activePositiveCases} active positive eval case(s); ${EXPLORATORY_MIN.positive}+ recommended before non-exploratory use`,
    );
  }

  if (belowSplitFloor(split, EXPLORATORY_MIN)) {
    gaps.push(
      `split has val=${split.val}, test=${split.test}; ${EXPLORATORY_MIN.val}+ val and ${EXPLORATORY_MIN.test}+ test cases recommended before non-exploratory use`,
    );
  }

  if (activePositiveCases < OFFICIAL_RECOMMENDED.positive) {
    gaps.push(
      `below official-parity recommendation of ${OFFICIAL_RECOMMENDED.positive}+ positive cases`,
    );
  }

  if (belowSplitFloor(split, OFFICIAL_RECOMMENDED)) {
    gaps.push(
      `below official-parity split recommendation of ${OFFICIAL_RECOMMENDED.val}+ validation and ${OFFICIAL_RECOMMENDED.test}+ test cases`,
    );
  }

  if (official && !quality.officialFloorMet) {
    proofBlockers.push(...quality.blockers.map((blocker) => `dataset floor: ${blocker}`));
  }
};

const collectModelGaps = function collectModelGaps({ mode, configInfo, official }, report) {
  const { gaps, proofBlockers } = report;

  const requiredPins = official ? requiredModelPinNames(mode, configInfo) : [];

  const gapPins = new Set([
    ...requiredPins,
    ...(mode === "codex-cli-all"
      ? ["target", "codex_cli_judge_model", "codex_cli_reflection_model"]
      : []),
  ]);

  const visiblePins = Object.entries(configInfo.modelPins).filter(
    ([key, state]) => gapPins.has(key) || state.value,
  );

  for (const [key, state] of visiblePins) {
    let blocker = null;

    if (state.status === "inherited_default") {
      gaps.push(`${key} model is blank and will inherit runtime defaults`);
      blocker = `${key} model pin is required`;
    } else if (state.status === "env_missing") {
      gaps.push(`${key} model uses ${state.value}, but ${state.env} is not present`);
      blocker = `${key} model env ${state.env} is missing`;
    }

    if (blocker && requiredPins.includes(key)) {
      proofBlockers.push(blocker);
    }
  }
};

const collectConfigGaps = function collectConfigGaps(configInfo, schemaCheck, report) {
  const { gaps, proofBlockers } = report;

  if (schemaCheck.status === "review_required") {
    proofBlockers.push(
      `generated config has unsupported keys: ${schemaCheck.unsupportedKeys.map((item) => item.path).join(", ")}`,
    );
  }

  if (schemaCheck.status === "missing_config") {
    proofBlockers.push("generated config is missing");
  }

  if (
    configInfo.values.optimizer_lr_scheduler &&
    configInfo.values.optimizer_lr_scheduler !== "cosine"
  ) {
    gaps.push(`optimizer.lr_scheduler is ${configInfo.values.optimizer_lr_scheduler}, not cosine`);
  }

  if (configInfo.values.optimizer_use_slow_update === "false") {
    gaps.push("optimizer.use_slow_update is disabled");
  }

  if (configInfo.values.optimizer_use_meta_skill === "false") {
    gaps.push("optimizer.use_meta_skill is disabled");
  }
};

const parityStatus = function parityStatus(profile, report) {
  if (profile === "exploratory") {
    return "exploratory";
  }

  if (report.proofBlockers.length) {
    return "blocked";
  }

  return report.gaps.length ? "ready_with_gaps" : "ready";
};

export const officialParityReport = function officialParityReport(args, context) {
  const { providerOk, datasetCounts, configInfo, quality, schemaCheck, semanticJudge } = context;
  const { mode } = args;
  const effectiveProfile = mode === "codex-cli-all" ? "exploratory" : args.runProfile;
  const official = effectiveProfile === "official-parity";
  const report = { gaps: [], proofBlockers: [] };
  const { gaps, proofBlockers } = report;

  if (mode === "codex-cli-all") {
    gaps.push(
      "codex-cli-all is provider-free exploratory mode, not upstream-native optimizer parity",
    );
  }

  if (!official) {
    gaps.push("run profile is exploratory");
  }

  if (official && !providerOk) {
    proofBlockers.push(
      "provider-backed optimizer credentials or endpoint preflight are incomplete",
    );
  }

  proofBlockers.push(...semanticJudge.blockers);

  if (semanticJudge.status === "exploratory_only") {
    gaps.push(
      `judge backend ${semanticJudge.backend} is non-semantic and is allowed only for exploratory runs`,
    );
  }

  collectDatasetGaps({ quality, datasetCounts, official }, report);
  collectModelGaps({ mode, configInfo, official }, report);
  collectConfigGaps(configInfo, schemaCheck, report);

  const status = parityStatus(effectiveProfile, report);

  return {
    requestedRunProfile: args.runProfile,
    runProfile: effectiveProfile,
    officialParityStatus: status,
    proofStatus: status,
    officialParityGaps: gaps,
    proofBlockers: [...new Set(proofBlockers)],
    upstreamBehaviorBypassed: mode === "codex-cli-all" ? [...CODEX_CLI_BYPASSES] : [],
  };
};
