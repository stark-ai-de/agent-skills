import fs from "node:fs";
import path from "node:path";

const installUv = function installUv(steps, { root, run, resolveUvCommand }) {
  if (resolveUvCommand()) {
    return;
  }

  const toolsDir = path.join(root, ".agents/tools");
  fs.mkdirSync(toolsDir, { recursive: true });

  if (process.platform === "win32") {
    run(
      "powershell",
      ["-ExecutionPolicy", "ByPass", "-c", "irm https://astral.sh/uv/install.ps1 | iex"],
      { inherit: true, timeout: 1_200_000 },
    );
  } else {
    const installer = path.join(toolsDir, "uv-install.sh");
    run("curl", ["-LsSf", "https://astral.sh/uv/install.sh", "-o", installer], {
      inherit: true,
      timeout: 1_200_000,
    });
    run("sh", [installer], { inherit: true, timeout: 1_200_000 });
  }

  if (!resolveUvCommand()) {
    throw new Error(
      "uv installer finished, but uv was not found on PATH or common install paths. Refresh PATH and rerun setup.",
    );
  }

  steps.push("installed uv with the official Astral installer");
};

const createVenvWithUv = function createVenvWithUv(skillOptPath, args, steps, context) {
  const { run, resolveUvCommand } = context;

  if (!resolveUvCommand()) {
    installUv(steps, context);
  }

  const uv = resolveUvCommand();
  run(uv, ["venv", "--python", args.pythonVersion, ".venv"], {
    cwd: skillOptPath,
    inherit: true,
    timeout: 1_200_000,
  });
  steps.push(`created virtualenv with uv using Python ${args.pythonVersion}`);
};

const createVenvWithLocalPython = function createVenvWithLocalPython(
  skillOptPath,
  args,
  local,
  steps,
) {
  const { run, status: pythonStatus } = local;

  if (!pythonStatus.local.compatible) {
    throw new Error(
      `${args.python} is not compatible with SkillOpt setup; choose --install-uv or provide --python pointing to Python 3.10+.`,
    );
  }

  run(args.python, ["-m", "venv", ".venv"], { cwd: skillOptPath, inherit: true });
  steps.push(`created virtualenv with local ${pythonStatus.local.version}`);
};

const assertCanProvision = function assertCanProvision(status, args) {
  if (status.action_required === "choose_install_uv_or_local_python") {
    throw new Error(
      "uv is not installed. Choose whether to install uv with --install-uv or explicitly use local Python with --python-manager local.",
    );
  }

  if (status.action_required === "install_uv_or_install_manually" && !args.installUv) {
    throw new Error(
      "uv is not installed. Install uv first or rerun with --install-uv after approval.",
    );
  }

  if (status.action_required === "install_uv" && !args.installUv && !status.uv.installed) {
    throw new Error(
      "No compatible Python setup was found. Install uv first or rerun with --install-uv so uv can provision Python.",
    );
  }
};

export const ensurePythonReady = function ensurePythonReady(args, skillOptPath, steps, context) {
  const { run, detectPython } = context;
  const status = detectPython(args);
  const py = context.venvPython(skillOptPath);

  if (fs.existsSync(py)) {
    steps.push("reused existing virtualenv");

    return { ...status, selected: "existing-venv" };
  }

  assertCanProvision(status, args);

  if (status.selected === "local") {
    createVenvWithLocalPython(skillOptPath, args, { run, status }, steps);

    return status;
  }

  createVenvWithUv(skillOptPath, args, steps, context);

  return { ...status, selected: "uv" };
};
