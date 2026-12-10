const backendName = function backendName(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
};

const codexRoles = function codexRoles(values) {
  const targetBackend = backendName(values.target_backend);
  const judgeBackend = backendName(values.judge_backend);
  const reflectionBackend = backendName(values.reflection_backend);
  const activeRoles = [];

  if (targetBackend === "codex_exec") {
    activeRoles.push("target");
  }

  if (judgeBackend === "codex_cli") {
    activeRoles.push("judge");
  }

  if (reflectionBackend === "codex_cli") {
    activeRoles.push("reflection");
  }

  return { targetBackend, judgeBackend, reflectionBackend, activeRoles };
};

const inactiveCapability = {
  status: "not_applicable",
  command: null,
  strict_config: false,
  permission_config: false,
  probe: null,
  model_or_network_started: false,
  diagnostic: null,
};

export const codexExecutionIsolationReadiness = function codexExecutionIsolationReadiness(
  datasetCounts,
  configInfo,
  probeCapability,
) {
  const roles = codexRoles(configInfo.values);
  const split = datasetCounts.generated_active;
  const activePositiveCases = split?.exists ? split.positive : datasetCounts.eval_positive || 0;
  const required = roles.activeRoles.length > 0 && activePositiveCases > 0;
  const blockers = [];
  const result = { required, ...roles, activePositiveCases, blockers };

  if (!required) {
    return { status: "not_applicable", ...result, capability: inactiveCapability };
  }

  const capability = probeCapability(configInfo);

  if (capability.status === "supported") {
    return { status: "ready", ...result, capability };
  }

  blockers.push(
    `active Codex ${roles.activeRoles.join("/")} execution requires a verified strict read-isolated permission profile`,
  );

  return { status: "blocked", ...result, capability };
};

const visualFlag = function visualFlag(value) {
  const clean = String(value ?? "").trim();

  return !clean || clean.toLowerCase() === "true";
};

const visualOptions = function visualOptions(values, split, drawioCli) {
  return {
    activeSplitDir: split?.path || values.split_dir || "",
    visualEvalPolicy: values.visual_eval_policy || "",
    targetBackend: backendName(values.target_backend),
    drawioCli,
    toolRolloutForVisualAssertions: visualFlag(values.tool_rollout_for_visual_assertions),
    requireDrawioCliForVisualRollouts: visualFlag(values.require_drawio_cli_for_visual_rollouts),
    visualExecTimeoutSeconds: Number(values.visual_exec_timeout || 0) || null,
  };
};

const rolloutResult = function rolloutResult(options, caseCounts, isolationRequired) {
  const { active, total, positive } = caseCounts;

  if (positive > 0 && active === 0) {
    const note = isolationRequired
      ? "Codex read isolation remains mandatory."
      : "The provider-backed target remains text-only.";

    return {
      status: "text_only_ready",
      blockers: [],
      warnings: [
        `${total} visual assertion eval case(s) are excluded from the active text-only split ${options.activeSplitDir}; text-only bypasses draw.io readiness only. ${note}`,
      ],
    };
  }

  if (!options.toolRolloutForVisualAssertions) {
    return {
      status: "blocked",
      blockers: ["visual assertions exist but tool_rollout_for_visual_assertions is disabled"],
      warnings: [],
    };
  }

  if (options.requireDrawioCliForVisualRollouts && !options.drawioCli.installed) {
    return {
      status: "missing_drawio_cli",
      blockers: [
        `${active} active visual assertion eval case(s) require draw.io Desktop CLI on PATH`,
      ],
      warnings: [
        `${active} active visual assertion eval case(s) will fast-fail until drawio or diagrams.net is on PATH, or an explicitly text-only split is used.`,
      ],
    };
  }

  return { status: "ready", blockers: [], warnings: [] };
};

const artifactResult = function artifactResult(options, caseCounts, codexIsolation) {
  const { active, total } = caseCounts;

  if (!(total > 0)) {
    return { status: "not_applicable", blockers: [], warnings: [] };
  }

  if (active > 0 && options.targetBackend !== "codex_exec") {
    const backend = options.targetBackend || "the configured provider target";

    return {
      status: "unsupported_visual_target_backend",
      blockers: [
        `active visual assertion cases require target_backend=codex_exec; ${backend} cannot create local artifacts`,
      ],
      warnings: [
        "Provider-backed target runs must select the generated text-only split when source evals include visual assertions.",
      ],
    };
  }

  if (codexIsolation.required && codexIsolation.capability.status !== "supported") {
    return {
      status: "unsupported_codex_permission_profile",
      blockers: [
        "active Codex target cases require a verified strict custom permission profile, including text-only rollouts",
      ],
      warnings: [],
    };
  }

  return rolloutResult(options, caseCounts, codexIsolation.required);
};

export const visualArtifactReadiness = function visualArtifactReadiness(
  datasetCounts,
  configInfo,
  codexIsolation,
  drawioCli,
) {
  const split = datasetCounts.generated_active;
  const total = datasetCounts.positive_with_visual_assertions || 0;
  const active = split?.positive_with_visual_assertions ?? total;
  const positive = split?.positive || 0;
  const options = visualOptions(configInfo.values, split, drawioCli);

  const { status, blockers, warnings } = artifactResult(
    options,
    { active, total, positive },
    codexIsolation,
  );

  return {
    status,
    visualAssertionCases: total,
    activeVisualAssertionCases: active,
    ...options,
    codexPermissionProfile: codexIsolation.capability,
    blockers,
    warnings,
  };
};
