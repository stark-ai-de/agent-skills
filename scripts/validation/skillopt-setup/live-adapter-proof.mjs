import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { patchesByPath, writeClone, writeManifest } from "./live-adapter-proof-fixtures.mjs";
import { providerTestEnv } from "./readiness-command.mjs";

const mutations = [
  {
    file: "scripts/train.py",
    replacement: `# from skillopt.envs.agent_skills.adapter import AgentSkillsAdapter
# _ENV_REGISTRY["agent_skills"] = AgentSkillsAdapter
`,
    blocker: "train.py is missing",
    message: "manifest ready status hid a removed live registry patch",
  },
  {
    file: "skillopt/config.py",
    replacement: `# _ENV_PLACEHOLDER_ALLOWLIST = frozenset({"SKILLOPT_OPTIMIZER_MODEL"})
# def _expand_safe_env_placeholders(cfg): return cfg
# cfg = _expand_safe_env_placeholders(cfg)
`,
    blocker: "structural safe model",
    message: "comment-only safe environment markers passed live patch proof",
  },
  {
    file: "skillopt/engine/trainer.py",
    replacement: `# requested_steps_per_epoch = int(cfg.get("steps_per_epoch", 0) or 0)
# steps_per_epoch = requested_steps_per_epoch if requested_steps_per_epoch > 0 else auto_steps_per_epoch
# steps_source = "configured" if requested_steps_per_epoch > 0 else "auto"
`,
    blocker: "structural configured steps",
    message: "comment-only trainer markers passed live patch proof",
  },
];

const initClone = (clone, run) => {
  const commands = [
    ["init", ["init", "--quiet"]],
    ["identity", ["config", "user.name", "SkillOpt Validator"]],
    ["email", ["config", "user.email", "skillopt-validator@example.invalid"]],
    ["add", ["add", "."]],
    ["commit", ["commit", "--quiet", "-m", "fixture"]],
  ];

  for (const [label, args] of commands) {
    run(`live patch git ${label}`, "git", args, { cwd: clone });
  }

  return run("live patch git rev-parse", "git", ["rev-parse", "HEAD"], { cwd: clone }).trim();
};

const inspect = ({ tempRepo, runReadinessJson }) =>
  runReadinessJson(tempRepo, "live-patch-skill", "codex-cli-all", { env: providerTestEnv() }).parsed
    .liveAdapterPatchCheck;

const assertBlocked = (live, blocker, message) => {
  if (
    live?.status !== "refresh_required" ||
    !live.blockers.some((item) => item.includes(blocker))
  ) {
    throw new Error(message);
  }
};

const checkMutations = (context) => {
  for (const mutation of mutations) {
    const file = path.join(context.clone, mutation.file);
    context.writeFile(file, mutation.replacement);
    assertBlocked(inspect(context), mutation.blocker, mutation.message);
    context.writeFile(file, patchesByPath.get(mutation.file));
  }
};

const checkChangedCommit = (context) => {
  const { clone, run, writeFile } = context;
  writeFile(path.join(clone, "commit-change.txt"), "new commit\n");
  run("live patch changed commit add", "git", ["add", "."], { cwd: clone });
  run("live patch changed commit", "git", ["commit", "--quiet", "-m", "changed clone"], {
    cwd: clone,
  });

  assertBlocked(
    inspect(context),
    "commit does not match",
    "manifest ready status hid a changed live SkillOpt clone commit",
  );
};

export const validateLiveAdapterPatchProof = (input) => {
  const tempRepo = fs.mkdtempSync(path.join(os.tmpdir(), "skillopt-live-patch-"));
  const clone = path.join(tempRepo, ".agents/tools/SkillOpt");
  const context = { ...input, tempRepo, clone };

  try {
    writeClone(tempRepo, clone, input.writeFile);

    const commit = initClone(clone, input.run);
    writeManifest({ ...context, commit });

    const live = inspect(context);

    if (live?.status !== "matched") {
      throw new Error(
        `valid live SkillOpt patches did not match manifest proof: ${JSON.stringify(live)}`,
      );
    }

    checkMutations(context);
    checkChangedCommit(context);
  } finally {
    fs.rmSync(tempRepo, { recursive: true, force: true });
  }
};
