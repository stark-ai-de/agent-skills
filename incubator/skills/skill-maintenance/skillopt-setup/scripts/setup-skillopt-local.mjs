#!/usr/bin/env node
import { defaultRunProfile } from "./run-metadata.mjs";
import { redactLocalOutput as redact } from "./diagnostic-redaction.mjs";
import path from "node:path";
import { parseSetupArgs } from "./setup-arguments.mjs";

import { createVisualPolicy } from "./setup-visual-policy.mjs";
import { createPythonSetup } from "./setup-python.mjs";
import { createSetupPlatform } from "./setup-platform.mjs";

import { existingSetupState, removeExistingSetup } from "./setup-existing-workspace.mjs";
import {
  printCleanup,
  printDryRun,
  printSetupChoiceRequired,
  printTrainingHandoff,
} from "./setup-terminal.mjs";
import { readinessSummary, strictTrainingReadiness } from "./setup-readiness.mjs";
import { trainingPlan } from "./setup-training-plan.mjs";
import { ensureAgentsIgnored, setupSkillOpt } from "./setup-installation.mjs";

const root = process.cwd();
const skillRoot = path.resolve(import.meta.dirname, "..");

const relative = function relative(file) {
  return path.relative(root, file).replaceAll("\\", "/");
};

const skillScriptCommand = function skillScriptCommand(script) {
  return relative(path.join(skillRoot, "scripts", script));
};

const {
  run,
  commandResult,
  resolveUvCommand: resolveUv,
  detectDrawioCli,
} = createSetupPlatform(root);

const { effectiveVisualPolicy, trainingSplitDir } = createVisualPolicy(root, detectDrawioCli);

const { resolveUvCommand, detectPython, ensurePythonReady } = createPythonSetup({
  root,
  resolveUvCommand: resolveUv,
  commandResult,
  run,
});

const commandPlan = function commandPlan(args, skillOptPath) {
  const existingSetup = existingSetupState(root, skillOptPath);

  return {
    local_workspace: relative(path.dirname(skillOptPath)),
    existing_setup: existingSetup,
    run_profile: args.runProfile,
    visual_eval_policy_requested: args.visualEvalPolicy,
    visual_eval_policy_effective: effectiveVisualPolicy(args),
    split_dir: `.agents/skillopt-work/${args.skill}/${trainingSplitDir(args)}`,
    python_alternatives: {
      install_uv:
        "ask for approval to install uv, then rerun production-grade setup with --install-uv",
      use_local_python:
        "ask for approval to use local Python, then rerun production-grade setup with --python-manager local",
    },
    recommended_training_location: "new_terminal_from_repo_root_for_full_logs_and_user_control",
    ...trainingPlan(args, { trainingSplitDir, skillScriptCommand }),
    agent_execution_question: `Recommended: paste the SkillOpt training command for ${args.skill} into a new terminal from the repo root. Should I run SkillOpt training for ${args.skill} in this agent session anyway?`,
  };
};

const modeNote = function modeNote(mode, runProfile = defaultRunProfile(mode)) {
  if (mode === "codex-cli-all") {
    return "codex-cli-all avoids provider credentials by using Codex CLI for target rollouts, semantic LLM judging, and adapter-managed reflection through the user's Codex login. It keeps slow update and meta skill disabled because those upstream epoch-boundary mechanisms call provider-backed chat_optimizer. It is exploratory, not upstream-native official optimizer parity.";
  }

  if (mode === "hybrid-codex-target") {
    return `hybrid-codex-target uses Codex CLI for target rollouts and judging, but native SkillOpt optimizer/reflection still needs provider credentials. Run profile: ${runProfile}.`;
  }

  return `native-provider uses provider-backed target rollouts and optimizer/reflection, so provider credentials are required. Run profile: ${runProfile}.`;
};

const runBundledScript = function runBundledScript(script, args, options = {}) {
  return run(process.execPath, [path.join(skillRoot, "scripts", script), ...args], options);
};

const productionQuestion = function productionQuestion(args, plan) {
  const setupPhrase = plan.existing_setup.present
    ? "using the existing .agents setup"
    : "creating the .agents setup";

  return `Continue with production-grade setup for ${args.skill} ${setupPhrase} in ${args.mode} ${args.runProfile} mode?`;
};

const existingSetupChoiceRequired = function existingSetupChoiceRequired(args, plan) {
  return (
    plan.existing_setup.present &&
    !args.existingSetupChoice &&
    !args.resetExisting &&
    !args.cleanupOnly
  );
};

const dryRunPlan = function dryRunPlan(plan) {
  return {
    local_workspace: plan.local_workspace,
    existing_setup: plan.existing_setup,
    run_profile: plan.run_profile,
    runProfile: plan.run_profile,
    visual_eval_policy_requested: plan.visual_eval_policy_requested,
    visual_eval_policy_effective: plan.visual_eval_policy_effective,
    split_dir: plan.split_dir,
    python_alternatives: plan.python_alternatives,
  };
};

const args = parseSetupArgs(process.argv.slice(2));
const skillOptPath = path.resolve(root, args.skillopt);
const plan = commandPlan(args, skillOptPath);
const pythonStatus = detectPython(args);

if (!args.approved) {
  if (existingSetupChoiceRequired(args, plan)) {
    const nextQuestion =
      "Remove the current local SkillOpt setup before continuing, or reuse/update it?";

    const result = {
      ok: false,
      dry_run: true,
      blocked: "existing_setup_choice_required",
      message:
        "Current local SkillOpt setup exists. Ask whether to remove it before continuing or reuse/update it.",
      selected_mode: args.mode,
      run_profile: args.runProfile,
      runProfile: args.runProfile,
      target_skill: args.skill,
      plan: dryRunPlan(plan),
      cleanup_scope:
        "global .agents SkillOpt setup only: .agents/tools/SkillOpt, .agents/tools/SkillOpt.commit, and .agents/skillopt-work; excludes .agents/skills",
      next_question: nextQuestion,
    };

    if (args.json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      printSetupChoiceRequired(plan, nextQuestion);
    }

    process.exit(0);
  }

  const readiness = readinessSummary(args, { skillRoot, commandResult });
  const nextQuestion = productionQuestion(args, plan);

  const dryRun = {
    ok: true,
    dry_run: true,
    message: plan.existing_setup.present
      ? "Dry-run complete. Existing setup is present and unchanged."
      : "Dry-run complete. Ask whether to continue with production-grade setup.",
    selected_mode: args.mode,
    run_profile: args.runProfile,
    runProfile: args.runProfile,
    mode_note: modeNote(args.mode, args.runProfile),
    target_skill: args.skill,
    python: pythonStatus,
    readiness,
    plan: dryRunPlan(plan),
    next_question: nextQuestion,
  };

  if (args.json) {
    console.log(JSON.stringify(dryRun, null, 2));
  } else {
    printDryRun(dryRun, plan);
  }

  process.exit(0);
}

const steps = [];

try {
  ensureAgentsIgnored(root);

  if (args.cleanupOnly) {
    if (!args.approved) {
      throw new Error("--cleanup-only requires --approved");
    }

    removeExistingSetup(root, skillOptPath, steps);

    const result = {
      ok: true,
      cleanup_only: true,
      steps,
    };

    if (args.json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      printCleanup(steps);
    }

    process.exit(0);
  }

  if (args.approved && existingSetupChoiceRequired(args, plan)) {
    throw new Error(
      "Current local SkillOpt setup exists. Ask whether to clean it up or reuse/update it before production-grade setup.",
    );
  }

  if (args.resetExisting) {
    removeExistingSetup(root, skillOptPath, steps);
  }

  setupSkillOpt(args, skillOptPath, steps, { root, run, ensurePythonReady, resolveUvCommand });

  runBundledScript("prepare-skillopt-split.mjs", ["--skill", args.skill, "--seed", args.seed], {
    inherit: !args.json,
  });
  steps.push("prepared split data");

  runBundledScript(
    "prepare-local-skillopt-adapter.mjs",
    [
      "--skill",
      args.skill,
      "--skillopt",
      relative(skillOptPath),
      "--mode",
      args.mode,
      "--run-profile",
      args.runProfile,
      "--run-name",
      args.runName,
      "--visual-eval-policy",
      args.visualEvalPolicy,
    ],
    { inherit: !args.json },
  );
  steps.push("prepared local adapter and configs");

  if (args.probeCodex && args.mode.includes("codex")) {
    runBundledScript("probe-codex-cli.mjs", ["--json"], {
      inherit: !args.json,
      timeout: 300_000,
    });
    steps.push("ran Codex CLI login probe");
  }

  if (args.strictTrainingReady) {
    strictTrainingReadiness(args, { skillRoot, commandResult });
    steps.push("strict training readiness passed");
  }

  const result = {
    ok: true,
    dry_run: false,
    selected_mode: args.mode,
    run_profile: args.runProfile,
    runProfile: args.runProfile,
    target_skill: args.skill,
    strict_training_ready: args.strictTrainingReady,
    skillopt_path: relative(skillOptPath),
    steps,
    recommended_training_location: plan.recommended_training_location,
    terminal_training_command: plan.terminal_training_command,
    continue_after_setup: plan.continue_after_setup,
    post_training_steps: plan.post_training_steps,
    post_training_commands: plan.post_training_commands,
    eval_only_command: plan.eval_only_command,
    webui_command: plan.webui_command,
    agent_execution_question: plan.agent_execution_question,
  };

  if (args.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log("");
    console.log("SkillOpt local setup complete.");

    for (const step of steps) {
      console.log(`- ${step}`);
    }

    console.log("");
    printTrainingHandoff(plan);
  }
} catch (error) {
  const result = {
    ok: false,
    dry_run: false,
    selected_mode: args.mode,
    target_skill: args.skill,
    skillopt_path: relative(skillOptPath),
    completed_steps: steps,
    error: redact(error.message),
  };

  if (args.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.error("SkillOpt local setup failed.");

    for (const step of steps) {
      console.error(`- ${step}`);
    }

    console.error(redact(error.message));
  }

  process.exit(1);
}
