const printData = function printData(summary) {
  console.log(`- Data floor: ${summary.data_floor}; ${summary.benchmark_classification}`);

  if (summary.dataset_counts) {
    const generated = summary.dataset_counts.generated || {};
    console.log(
      `- Data: ${summary.dataset_counts.eval_positive} positive, ${summary.dataset_counts.eval_negative} negative; generated split train ${generated.train}, val ${generated.val}, test ${generated.test}`,
    );
  }

  if (summary.visual_artifact_readiness?.visualAssertionCases > 0) {
    console.log(
      `- Visual artifact readiness: ${summary.visual_artifact_readiness.status}; active visual cases ${summary.visual_artifact_readiness.activeVisualAssertionCases}`,
    );

    if (summary.visual_artifact_readiness.activeSplitDir) {
      console.log(`- Active split dir: ${summary.visual_artifact_readiness.activeSplitDir}`);
    }
  }
};

const printEnvironment = function printEnvironment(summary) {
  if (summary.model_pin_blockers.length) {
    console.log(`- Missing model pin env: ${summary.model_pin_blockers.join(", ")}`);
  }

  if (summary.adapter_manifest && summary.adapter_manifest.status !== "matched") {
    console.log(`- Adapter manifest: ${summary.adapter_manifest.status}`);
  }

  console.log(`- Codex login probe: ${summary.codex_probe}`);

  if (summary.provider_free_alternative) {
    console.log(`- Provider-free alternative: ${summary.provider_free_alternative}.`);
  }
};

const printReadinessSummary = function printReadinessSummary(summary) {
  console.log("");
  console.log("Readiness summary:");

  if (!summary.available) {
    console.log(`- unavailable: ${summary.error}`);

    return;
  }

  console.log(`- Target: ${summary.target_path || "<unresolved>"} (${summary.target_maturity})`);

  if (summary.skillopt_commit) {
    console.log(`- SkillOpt commit: ${summary.skillopt_commit}`);
  }

  console.log(`- Setup readiness: ${summary.setup_readiness}`);

  if (summary.setup_blockers.length) {
    console.log(`- Setup blockers: ${summary.setup_blockers.join("; ")}`);
  }

  console.log(`- Training readiness: ${summary.training_readiness}`);

  if (summary.training_blockers.length) {
    console.log(`- Training blockers: ${summary.training_blockers.join("; ")}`);
  }

  console.log(`- Proof status: ${summary.proof_status}`);

  if (summary.proof_blockers.length) {
    console.log(`- Proof blockers: ${summary.proof_blockers.join("; ")}`);
  }

  printData(summary);
  printEnvironment(summary);
};

export const printTrainingHandoff = function printTrainingHandoff(plan) {
  console.log("Recommended SkillOpt start command:");
  console.log(
    "Paste this into a new terminal from the repo root. It streams logs, then prints the result summary and dry-run adoption preview automatically:",
  );
  console.log("```bash");
  console.log(plan.terminal_training_command);
  console.log("```");
  console.log("");
  console.log(
    "Rerunning the same command should resume from SkillOpt runtime state for the same output directory when that file exists.",
  );
  console.log("");
  console.log("Manual result commands, if you want to rerun them later:");

  for (const step of plan.post_training_steps) {
    console.log(`# ${step.description}`);
    console.log("```bash");
    console.log(step.command);
    console.log("```");
  }

  console.log("");
  console.log(plan.agent_execution_question);
};

const printExistingSetupChoice = function printExistingSetupChoice(plan) {
  if (!plan.existing_setup.present) {
    return;
  }

  console.log("");
  console.log("Existing local SkillOpt setup detected:");

  for (const entry of plan.existing_setup.paths) {
    console.log(`- ${entry.kind}: ${entry.path}`);
  }

  console.log("");
  console.log(
    "Cleanup is global to the local SkillOpt setup: it removes .agents/tools/SkillOpt, .agents/tools/SkillOpt.commit, and all .agents/skillopt-work contents. It does not remove .agents/skills.",
  );
  console.log("Dry-run did not remove it.");
};

export const printSetupChoiceRequired = function printSetupChoiceRequired(plan, nextQuestion) {
  console.log("Current local SkillOpt setup detected:");

  for (const entry of plan.existing_setup.paths) {
    console.log(`- ${entry.kind}: ${entry.path}`);
  }

  console.log("");
  console.log(
    "Cleanup is global to the local SkillOpt setup: it removes .agents/tools/SkillOpt, .agents/tools/SkillOpt.commit, and all .agents/skillopt-work contents. It does not remove .agents/skills.",
  );
  console.log("");
  console.log("Choose before dry-run or production-grade setup:");
  console.log(nextQuestion);
};

export const printDryRun = function printDryRun(result, plan) {
  const { python } = result;

  console.log("SkillOpt local setup dry run");
  console.log(`Target skill: ${result.target_skill}`);
  console.log(`Mode: ${result.selected_mode}`);
  console.log(`Run profile: ${result.run_profile}`);
  console.log(`Mode note: ${result.mode_note}`);
  console.log(`Workspace: ${plan.local_workspace}`);
  console.log(`Python setup: ${python.uv.installed ? "uv" : python.action_required}`);
  printExistingSetupChoice(plan);
  printReadinessSummary(result.readiness);

  if (python.action_required) {
    console.log("");
    console.log("Python setup alternatives:");
    console.log(`- Install uv: ${plan.python_alternatives.install_uv}`);
    console.log(`- Use local Python: ${plan.python_alternatives.use_local_python}`);
  }

  console.log("");
  console.log(`Next question: ${result.next_question}`);
};

export const printCleanup = function printCleanup(steps) {
  console.log("SkillOpt local setup cleanup complete.");

  for (const step of steps) {
    console.log(`- ${step}`);
  }
};
