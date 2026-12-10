import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export const webuiStatus = function webuiStatus(root, shouldCheck) {
  if (!shouldCheck) {
    return { status: "not_checked", detail: "run with --webui-check to verify importability" };
  }

  const skillOptPath = path.join(root, ".agents/tools/SkillOpt");

  const python =
    process.platform === "win32"
      ? path.join(skillOptPath, ".venv", "Scripts", "python.exe")
      : path.join(skillOptPath, ".venv", "bin", "python");

  if (!fs.existsSync(python)) {
    return { status: "blocked", detail: "SkillOpt virtualenv is missing" };
  }

  const result = spawnSync(
    python,
    [
      "-c",
      "import importlib.util; raise SystemExit(0 if importlib.util.find_spec('skillopt_webui') else 1)",
    ],
    { cwd: skillOptPath, encoding: "utf-8", timeout: 30_000 },
  );

  return result.status === 0
    ? { status: "available", detail: "skillopt_webui importable" }
    : { status: "not_installed", detail: "optional webui extra is not importable" };
};
