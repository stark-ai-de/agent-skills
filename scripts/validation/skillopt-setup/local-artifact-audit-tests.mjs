import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  writeFreshAuditFixture,
  writeStaleAuditFixture,
} from "./local-artifact-audit-fixtures.mjs";

const runAudit = ({ root, skillRoot }, { tempRepo, skillName }) =>
  spawnSync(
    process.execPath,
    [
      path.join(skillRoot, "scripts/audit-skillopt-local-artifacts.mjs"),
      "--root",
      tempRepo,
      "--skill",
      skillName,
      "--json",
    ],
    { cwd: root, encoding: "utf-8", timeout: 30_000 },
  );

const withAudit = (context, fixture) => {
  const tempRepo = fs.mkdtempSync(path.join(os.tmpdir(), fixture.prefix));

  try {
    fixture.writeFixture(tempRepo, fixture.skillName, context.writeFile);

    const audit = runAudit(context, { tempRepo, skillName: fixture.skillName });

    if (audit.status !== 0) {
      throw new Error(
        `${fixture.label} smoke failed: ${audit.status}\n${audit.stdout}\n${audit.stderr}`,
      );
    }

    if (fixture.rejectAbsolutePath && audit.stdout.includes(tempRepo)) {
      throw new Error("local artifact audit leaked an absolute temporary path");
    }

    fixture.check(JSON.parse(audit.stdout), fixture.skillName);
  } finally {
    fs.rmSync(tempRepo, { recursive: true, force: true });
  }
};

const checkLegacyManifest = (parsed) => {
  const globalManifest = parsed.manifests.find(
    (item) => item.path === ".agents/skillopt-work/adapter-manifest.json",
  );

  if (
    globalManifest?.status !== "legacy_compatibility_copy" ||
    globalManifest.target_specific !== false
  ) {
    throw new Error(
      "local artifact audit did not classify a current legacy global manifest as compatibility-only",
    );
  }

  if (!globalManifest.warnings.some((warning) => warning.includes("legacy/global"))) {
    throw new Error("local artifact audit did not warn that the global manifest is legacy");
  }
};

const checkLocalClassification = (parsed) => {
  const toolClone = parsed.classifications.find((item) => item.path === ".agents/tools/SkillOpt");

  if (toolClone?.classification !== "local_tooling_do_not_move") {
    throw new Error("local artifact audit did not classify SkillOpt clone as do_not_move");
  }

  const installedCopy = parsed.classifications.find(
    (item) => item.path === ".agents/skills/skillopt-setup",
  );

  if (installedCopy?.classification !== "installed_skill_copy_compare_only") {
    throw new Error(
      "local artifact audit did not classify installed skill copy as comparison-only",
    );
  }
};

const checkStale = (parsed, skillName) => {
  checkLocalClassification(parsed);

  const workspace = parsed.workspaces.find((item) => item.skill === skillName);

  if (!workspace || workspace.move_action !== "do_not_move_raw_workspace") {
    throw new Error(
      "local artifact audit did not classify generated workspaces as raw local state",
    );
  }

  checkLegacyManifest(parsed);

  if (workspace.run_summaries.regressing_runs !== 1) {
    throw new Error("local artifact audit did not detect the regressing run summary");
  }

  if (workspace.manifest.status !== "refresh_required") {
    throw new Error(
      `local artifact audit expected stale manifest refresh_required, got ${workspace.manifest.status}`,
    );
  }

  if (!parsed.recommendations.some((item) => item.includes("negative held-out test"))) {
    throw new Error("local artifact audit did not recommend blocking negative test-delta adoption");
  }
};

const checkFresh = (parsed, skillName) => {
  const workspace = parsed.workspaces.find((item) => item.skill === skillName);

  const targetStatus = workspace?.manifest?.status;

  if (targetStatus !== "matched") {
    throw new Error(
      `fresh local artifact audit expected target manifest matched, got ${targetStatus}`,
    );
  }

  const globalManifest = parsed.manifests.find(
    (item) => item.path === ".agents/skillopt-work/adapter-manifest.json",
  );

  if (globalManifest?.status !== "legacy_compatibility_copy") {
    throw new Error(
      `fresh local artifact audit expected global manifest compatibility copy, got ${globalManifest?.status}`,
    );
  }

  if (
    parsed.recommendations.some((item) =>
      item.includes("Rerun production setup with reuse/refresh"),
    )
  ) {
    throw new Error(
      "fresh local artifact audit recommended rerunning setup only because a global compatibility manifest exists",
    );
  }
};

export const validateLocalArtifactAudit = (context) =>
  withAudit(context, {
    prefix: "skillopt-artifact-audit-",
    skillName: "audit-skill",
    label: "local artifact audit",
    rejectAbsolutePath: true,
    writeFixture: writeStaleAuditFixture,
    check: checkStale,
  });

export const validateLocalArtifactAuditFreshGlobalCompatibility = (context) =>
  withAudit(context, {
    prefix: "skillopt-artifact-audit-fresh-",
    skillName: "fresh-audit-skill",
    label: "fresh local artifact audit",
    rejectAbsolutePath: false,
    writeFixture: writeFreshAuditFixture,
    check: checkFresh,
  });
