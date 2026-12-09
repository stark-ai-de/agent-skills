import { evalOnlyCommand, trainingCommandParts } from "./setup-training-commands.mjs";

const webuiCommand = function webuiCommand() {
  return [
    "cd .agents/tools/SkillOpt",
    ". .venv/bin/activate",
    "python -m skillopt_webui.app --host 127.0.0.1 --port 7860",
  ].join("\n");
};

const webuiCheckCommand = function webuiCheckCommand() {
  return [
    "cd .agents/tools/SkillOpt",
    ". .venv/bin/activate",
    "python -c \"import importlib.util; raise SystemExit(0 if importlib.util.find_spec('skillopt_webui') else 1)\"",
  ].join("\n");
};

const postTrainingSteps = function postTrainingSteps(args, { skillScriptCommand, evalCommand }) {
  return [
    {
      description: "Return to the repo root.",
      command: "cd ../../..",
    },
    {
      description:
        "Verify expected run artifacts and proof blockers without reading raw transcripts.",
      command: `node ${skillScriptCommand("verify-skillopt-run-artifacts.mjs")} --skill ${args.skill} --run .agents/skillopt-work/${args.skill}/outputs/${args.runName} --terminal`,
    },
    {
      description: "Summarize the SkillOpt run without raw transcripts.",
      command: `node ${skillScriptCommand("summarize-skillopt-run.mjs")} --skill ${args.skill} --run .agents/skillopt-work/${args.skill}/outputs/${args.runName} --terminal`,
    },
    {
      description: "Preview best_skill.md adoption; dry-run only, no tracked edits.",
      command: `node ${skillScriptCommand("apply-skillopt-best.mjs")} --skill ${args.skill} --best .agents/skillopt-work/${args.skill}/outputs/${args.runName}/best_skill.md --dry-run --summary`,
    },
    {
      description: "Evaluate best_skill.md on all splits without another training run.",
      command: evalCommand,
    },
    {
      description: "Check whether the optional SkillOpt WebUI package is importable.",
      command: webuiCheckCommand(),
    },
    {
      description:
        "Optionally open SkillOpt WebUI for local .agents outputs after installing the webui extra if needed.",
      command: webuiCommand(),
    },
  ];
};

export const trainingPlan = function trainingPlan(args, context) {
  const training = trainingCommandParts(args, context);
  const evalCommand = evalOnlyCommand(args, context.trainingSplitDir);
  const steps = postTrainingSteps(args, { ...context, evalCommand });

  return {
    terminal_training_command: training.join("\n"),
    continue_after_setup: [
      `# Recommended: paste this into a new terminal from the repo root to run SkillOpt for ${args.skill}`,
      ...training,
      "# After training finishes, return to the repo root and inspect the result",
      ...steps.flatMap((step) => [`# ${step.description}`, step.command]),
    ],
    post_training_steps: steps,
    post_training_commands: steps.map((step) => step.command),
    eval_only_command: evalCommand,
    webui_command: webuiCommand(),
  };
};
