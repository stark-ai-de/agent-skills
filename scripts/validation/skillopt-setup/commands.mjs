import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import path from "node:path";

const root = process.cwd();
const skillRoot = path.join(root, "incubator/skills/skill-maintenance/skillopt-setup");

const invokeSkill = (tool, args, cwd) =>
  spawnSync(process.execPath, [path.join(skillRoot, "scripts", tool), ...args], {
    cwd,
    encoding: "utf-8",
    timeout: 30_000,
  });

export const invokeHybridReadiness = (tempRepo, skillName) =>
  invokeSkill(
    "check-skillopt-readiness.mjs",
    [
      "--skill",
      skillName,
      "--mode",
      "hybrid-codex-target",
      "--run-profile",
      "official-parity",
      "--no-codex-probe",
      "--json",
    ],
    tempRepo,
  );

export const invokeSplit = (tempRepo, skillName) =>
  invokeSkill(
    "prepare-skillopt-split.mjs",
    ["--skill", skillName, "--seed", "42", "--json"],
    tempRepo,
  );

export const invokeArtifactAudit = (tempRepo, skillName) =>
  invokeSkill(
    "audit-skillopt-local-artifacts.mjs",
    ["--root", tempRepo, "--skill", skillName, "--json"],
    root,
  );

export const stopGateway = async (child) => {
  if (child.exitCode === null) {
    child.kill("SIGTERM");
    await once(child, "exit");
  }
};

export const startGateway = (gateway, configPath, env) =>
  spawn(process.execPath, [gateway, "--config", configPath], {
    cwd: root,
    env: { ...process.env, ...env },
    stdio: ["ignore", "ignore", "pipe"],
  });
