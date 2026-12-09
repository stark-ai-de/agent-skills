import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { PYTHON_PATCH_AST_PROBE, SAFE_MODEL_ENV_PLACEHOLDERS } from "./readiness-python-patch-probe.mjs";

const patchFiles = [
  {
    file: "scripts/train.py",
    proofKey: "registry_train",
    missingMessage: "scripts/train.py is missing the structural live agent_skills registry patch",
  },
  {
    file: "scripts/eval_only.py",
    proofKey: "registry_eval",
    missingMessage: "scripts/eval_only.py is missing the structural live agent_skills registry patch",
  },
  {
    file: "skillopt/config.py",
    proofKey: "safe_env",
    missingMessage: "skillopt/config.py is missing the structural safe model environment expansion patch",
  },
  {
    file: "skillopt/engine/trainer.py",
    proofKey: "trainer_steps",
    missingMessage: "skillopt/engine/trainer.py is missing the structural configured steps-per-epoch patch",
  },
];

const probeFailure = function probeFailure(code) {
  if (code === "ENOENT") {
    return "python_unavailable";
  }

  return code === "ETIMEDOUT" ? "probe_timed_out" : "probe_failed";
};

const parseProof = function parseProof(stdout) {
  try {
    const parsed = JSON.parse(stdout);

    const checks = parsed?.checks;

    if (!checks || Object.getPrototypeOf(checks) !== Object.prototype) {
      return {
        status: "failed",
        diagnostic: "invalid_probe_output",
        checks: {},
      };
    }

    return {
      status: "completed",
      diagnostic: Object.keys(parsed.errors || {}).length ? "unparseable_python" : null,
      checks,
    };
  } catch {
    return { status: "failed", diagnostic: "invalid_probe_output", checks: {} };
  }
};

export const actualSkillOptCommit = function actualSkillOptCommit(skillOptPath, commandResult) {
  if (!fs.existsSync(skillOptPath)) {
    return null;
  }

  const result = commandResult("git", ["rev-parse", "HEAD"], {
    cwd: skillOptPath,
  });

  return result.ok && /^[a-f0-9]{40}$/iu.test(result.stdout) ? result.stdout : null;
};

const pythonAstPatchProof = function pythonAstPatchProof(skillOptPath, pythonCommand) {
  const files = patchFiles.map(({ file }) => path.join(skillOptPath, file));

  if (files.some((file) => !fs.existsSync(file))) {
    return {
      status: "failed",
      diagnostic: "required_file_missing",
      checks: {},
    };
  }

  const env = Object.fromEntries(
    ["PATH", "HOME", "USER", "LOGNAME", "LANG", "LC_ALL", "LC_CTYPE"].flatMap((name) =>
      process.env[name] ? [[name, process.env[name]]] : [],
    ),
  );

  const result = spawnSync(
    pythonCommand,
    [
      "-c",
      PYTHON_PATCH_AST_PROBE,
      JSON.stringify(SAFE_MODEL_ENV_PLACEHOLDERS),
      ...files,
    ],
    {
      cwd: skillOptPath,
      encoding: "utf-8",
      timeout: 5000,
      env,
      input: "",
    },
  );

  if (result.status !== 0) {
    return { status: "failed", diagnostic: probeFailure(result.error?.code), checks: {} };
  }

  return parseProof(result.stdout);
};

const fileProof = function fileProof(skillOptPath, proof, patch) {
  if (!fs.existsSync(path.join(skillOptPath, patch.file))) {
    return {
      status: "missing",
      blocker: `${patch.file} is missing from the live SkillOpt clone`,
    };
  }

  if (proof.status === "completed" && proof.checks[patch.proofKey] === true) {
    return { status: "matched" };
  }

  return { status: "refresh_required", blocker: patch.missingMessage };
};

const manifestCommitId = function manifestCommitId(manifest) {
  return manifest?.skillopt_commit || manifest?.skilloptCommit || null;
};

const commitBlockers = function commitBlockers(manifestCommit, liveCommit) {
  if (!manifestCommit && !liveCommit) {
    return [
      "adapter manifest is missing the SkillOpt commit identity",
      "live SkillOpt commit could not be resolved",
    ];
  }

  if (!manifestCommit) {
    return ["adapter manifest is missing the SkillOpt commit identity"];
  }

  if (!liveCommit) {
    return ["live SkillOpt commit could not be resolved"];
  }

  if (manifestCommit !== liveCommit) {
    return ["adapter manifest SkillOpt commit does not match the live clone"];
  }

  return [];
};

export const liveAdapterPatchCheck = function liveAdapterPatchCheck(
  skillOptPath,
  manifest,
  { pythonCommand, commandResult },
) {
  const blockers = [];
  const files = [];
  const proof = pythonAstPatchProof(skillOptPath, pythonCommand);

  for (const patch of patchFiles) {
    const { status, blocker } = fileProof(skillOptPath, proof, patch);

    files.push({ file: patch.file, status });

    if (blocker) {
      blockers.push(blocker);
    }
  }

  if (proof.status !== "completed") {
    blockers.push(`live SkillOpt structural patch proof failed: ${proof.diagnostic}`);
  }

  const manifestCommit = manifestCommitId(manifest);
  const liveCommit = actualSkillOptCommit(skillOptPath, commandResult);

  blockers.push(...commitBlockers(manifestCommit, liveCommit));

  return {
    status: blockers.length ? "refresh_required" : "matched",
    manifest_commit: manifestCommit,
    live_commit: liveCommit,
    proof_method: "python_ast",
    proof_status: proof.status,
    proof_diagnostic: proof.diagnostic,
    files,
    blockers: [...new Set(blockers)],
  };
};
