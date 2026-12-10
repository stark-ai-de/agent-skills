import fs from "node:fs";
import path from "node:path";

const existingSetupPaths = function existingSetupPaths(root, skillOptPath) {
  return [
    { kind: "skillopt_clone", path: skillOptPath },
    { kind: "skillopt_commit", path: path.join(root, ".agents/tools/SkillOpt.commit") },
    { kind: "skillopt_workdir", path: path.join(root, ".agents/skillopt-work") },
  ];
};

export const existingSetupState = function existingSetupState(root, skillOptPath) {
  const paths = [];

  for (const entry of existingSetupPaths(root, skillOptPath)) {
    if (fs.existsSync(entry.path)) {
      paths.push({ kind: entry.kind, path: path.relative(root, entry.path).replaceAll("\\", "/") });
    }
  }

  return {
    present: paths.length > 0,
    paths,
  };
};

const assertAgentsPath = function assertAgentsPath(root, file) {
  const rel = path.relative(root, file).replaceAll("\\", "/");

  if (
    rel.startsWith("../") ||
    rel === ".." ||
    path.isAbsolute(rel) ||
    !rel.startsWith(".agents/")
  ) {
    throw new Error(`Refusing to remove non-.agents path: ${rel}`);
  }

  return rel;
};

export const removeExistingSetup = function removeExistingSetup(root, skillOptPath, steps) {
  const existing = existingSetupPaths(root, skillOptPath).filter((entry) =>
    fs.existsSync(entry.path),
  );

  if (!existing.length) {
    steps.push("no existing SkillOpt setup to remove");

    return;
  }

  for (const entry of existing) {
    const rel = assertAgentsPath(root, entry.path);

    fs.rmSync(entry.path, { recursive: true, force: true });
    steps.push(`removed existing ${entry.kind}: ${rel}`);
  }
};
