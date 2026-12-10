const trainingDefaults = function trainingDefaults(args) {
  if (args.runProfile === "official-parity" && args.mode === "native-provider") {
    return { epochs: "4", batch: "40", workers: "8" };
  }

  if (args.runProfile === "official-parity" && args.mode === "hybrid-codex-target") {
    return { epochs: "4", batch: "20", workers: "4" };
  }

  if (args.mode === "native-provider") {
    return { epochs: "2", batch: "8", workers: "4" };
  }

  return args.mode === "hybrid-codex-target"
    ? { epochs: "2", batch: "4", workers: "2" }
    : { epochs: "1", batch: "2", workers: "1" };
};

const continueLine = (line) => `${line} \\`;

const trainingOutcome = function trainingOutcome(
  args,
  { repoRun, verifyCommand, summarizeCommand, previewCommand },
) {
  return [
    "  status=$?",
    '  if [ "$status" -eq 0 ]; then',
    `    echo "SkillOpt training finished successfully for ${args.skill}."`,
    `    echo "Log: ${repoRun}/training.log"`,
    '    cd "$skillopt_repo_root" || return',
    '    echo ""',
    `    echo "Artifact verification:"`,
    `    ${verifyCommand}`,
    "    verify_status=$?",
    '    if [ "$verify_status" -ne 0 ]; then',
    `      echo "Artifact verification reported proof blockers; continuing to summary for diagnostics."`,
    "    fi",
    '    echo ""',
    `    echo "Result summary:"`,
    `    ${summarizeCommand}`,
    '    echo ""',
    `    echo "Adoption preview:"`,
    `    ${previewCommand}`,
    "    preview_status=$?",
    '    if [ "$preview_status" -ne 0 ]; then',
    `      echo "Adoption preview reported review blockers; training still completed."`,
    "    fi",
    "  else",
    `    echo "SkillOpt training failed for ${args.skill} with exit code $status."`,
    `    echo "Log: ${repoRun}/training.log"`,
    '    cd "$skillopt_repo_root" || return',
    "  fi",
    '  return "$status"',
  ];
};

export const trainingCommandParts = function trainingCommandParts(
  args,
  { trainingSplitDir, skillScriptCommand },
) {
  const configFile = `agent-skills.${args.mode}.yaml`;
  const defaults = trainingDefaults(args);

  const workerArgs = [
    ["--num_epochs", defaults.epochs],
    ["--batch_size", defaults.batch],
    ["--workers", defaults.workers],
  ];

  const workRoot = `../../skillopt-work/${args.skill}`;
  const splitDir = `${workRoot}/${trainingSplitDir(args)}`;
  const outputRoot = `${workRoot}/outputs/${args.runName}`;
  const repoRun = `.agents/skillopt-work/${args.skill}/outputs/${args.runName}`;
  const summarizeCommand = `node ${skillScriptCommand("summarize-skillopt-run.mjs")} --skill ${args.skill} --run ${repoRun} --terminal`;
  const verifyCommand = `node ${skillScriptCommand("verify-skillopt-run-artifacts.mjs")} --skill ${args.skill} --run ${repoRun} --terminal`;
  const previewCommand = `node ${skillScriptCommand("apply-skillopt-best.mjs")} --skill ${args.skill} --best ${repoRun}/best_skill.md --dry-run --summary`;

  return [
    "run_skillopt_training() {",
    "  skillopt_repo_root=$(pwd)",
    "  set -o pipefail",
    "  cd .agents/tools/SkillOpt || return",
    "  . .venv/bin/activate",
    `  mkdir -p ${outputRoot}`,
    `  echo "Starting SkillOpt training for ${args.skill} (${args.mode}, ${args.runProfile})"`,
    `  echo "Rerunning this command should resume from ${repoRun}/runtime_state.json when SkillOpt has written one."`,
    `  echo "Streaming output and writing log to ${repoRun}/training.log"`,
    `  echo "If output pauses, a rollout, judge, or reflection subprocess is probably running."`,
    continueLine("  python -u scripts/train.py"),
    continueLine(`    --config ${workRoot}/configs/${configFile}`),
    continueLine(`    --split_dir ${splitDir}`),
    continueLine(`    --skill_init ${workRoot}/initial/skill-body.md`),
    continueLine(`    --out_root ${outputRoot}`),
    ...workerArgs.map(([name, value]) => continueLine(`    ${name} ${value}`)),
    `    2>&1 | tee ${outputRoot}/training.log`,
    ...trainingOutcome(args, { repoRun, verifyCommand, summarizeCommand, previewCommand }),
    "}",
    "run_skillopt_training",
  ];
};

export const evalOnlyCommand = function evalOnlyCommand(args, trainingSplitDir) {
  const configFile = `agent-skills.${args.mode}.yaml`;
  const workRoot = `../../skillopt-work/${args.skill}`;
  const splitDir = `${workRoot}/${trainingSplitDir(args)}`;
  const outputRoot = `${workRoot}/outputs/${args.runName}`;

  return [
    "run_skillopt_eval_only() {",
    "  skillopt_repo_root=$(pwd)",
    "  set -o pipefail",
    "  cd .agents/tools/SkillOpt || return",
    "  . .venv/bin/activate",
    `  echo "Evaluating best_skill.md for ${args.skill} without training"`,
    continueLine("  python -u scripts/eval_only.py"),
    continueLine(`    --config ${workRoot}/configs/${configFile}`),
    continueLine(`    --skill ${outputRoot}/best_skill.md`),
    continueLine("    --split all"),
    `    --split_dir ${splitDir} 2>&1 | tee ${outputRoot}/eval-only.log`,
    "  status=$?",
    '  cd "$skillopt_repo_root" || return',
    '  return "$status"',
    "}",
    "run_skillopt_eval_only",
  ].join("\n");
};
