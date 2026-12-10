import fs from "node:fs";
import path from "node:path";
import { venvPython } from "./setup-python.mjs";

export const ensureAgentsIgnored = function ensureAgentsIgnored(root) {
  const gitignorePath = path.join(root, ".gitignore");

  if (!fs.existsSync(gitignorePath)) {
    throw new Error(".gitignore is missing");
  }

  const ignored = fs
    .readFileSync(gitignorePath, "utf-8")
    .split(/\r?\n/u)
    .some((line) => line.trim() === ".agents/");

  if (!ignored) {
    throw new Error(".agents/ is not ignored; refusing local setup");
  }
};

const writeCommit = function writeCommit(skillOptPath, { root, run }) {
  const commit = run("git", ["rev-parse", "HEAD"], { cwd: skillOptPath }).trim();
  const commitPath = path.join(root, ".agents/tools/SkillOpt.commit");

  fs.mkdirSync(path.dirname(commitPath), { recursive: true });
  fs.writeFileSync(commitPath, `${commit}\n`, "utf-8");

  return commit;
};

const checkoutSkillOpt = function checkoutSkillOpt(args, skillOptPath, steps, run) {
  fs.mkdirSync(path.dirname(skillOptPath), { recursive: true });

  if (fs.existsSync(skillOptPath)) {
    steps.push("reused existing SkillOpt checkout");
  } else {
    run("git", ["clone", args.repo, skillOptPath], { inherit: true, timeout: 1_200_000 });
    steps.push("cloned SkillOpt");
  }

  if (args.ref) {
    run("git", ["fetch", "--tags", "--all"], {
      cwd: skillOptPath,
      inherit: true,
      timeout: 1_200_000,
    });
    run("git", ["checkout", args.ref], { cwd: skillOptPath, inherit: true });
    steps.push(`checked out ${args.ref}`);
  }
};

const useUvPip = function useUvPip(args, status) {
  return (
    status.selected === "uv" ||
    (status.selected === "existing-venv" && args.pythonManager !== "local" && status.uv.installed)
  );
};

const packageInstall = function packageInstall(
  skillOptPath,
  args,
  status,
  { run, resolveUvCommand },
) {
  const py = venvPython(skillOptPath);
  const options = { cwd: skillOptPath, inherit: true, timeout: 1_200_000 };

  if (useUvPip(args, status)) {
    const uv = resolveUvCommand();

    if (!uv) {
      throw new Error("uv is required for the selected Python setup but was not found.");
    }

    run(uv, ["pip", "install", "--python", py, "-e", "."], options);
  } else {
    run(py, ["-m", "pip", "install", "-e", "."], options);
  }

  run(py, ["-c", "import skillopt; print('SkillOpt import ok')"], {
    cwd: skillOptPath,
    inherit: true,
  });
};

export const setupSkillOpt = function setupSkillOpt(args, skillOptPath, steps, context) {
  checkoutSkillOpt(args, skillOptPath, steps, context.run);

  const commit = writeCommit(skillOptPath, context);

  steps.push(`recorded SkillOpt commit ${commit}`);

  const pythonStatus = context.ensurePythonReady(args, skillOptPath, steps);

  if (args.skipInstall) {
    steps.push("skipped pip install by request");

    return;
  }

  packageInstall(skillOptPath, args, pythonStatus, context);
  steps.push("installed SkillOpt editable package");
};
