import fs from "node:fs";
import path from "node:path";

const writeRunOutputs = (tempRepo, skillName, writeFile) => {
  writeFile(
    path.join(tempRepo, ".agents/skillopt-work", skillName, "outputs/run-001/history.json"),
    "[]\n",
  );

  for (let index = 0; index < 2050; index += 1) {
    writeFile(
      path.join(
        tempRepo,
        ".agents/skillopt-work",
        skillName,
        "outputs/000-noise",
        `step-${String(index).padStart(4, "0")}.json`,
      ),
      "{}\n",
    );
  }

  writeFile(
    path.join(tempRepo, ".agents/skillopt-work", skillName, "outputs/run-001/summary.json"),
    `${JSON.stringify(
      {
        config: { run_profile: "exploratory" },
        total_steps: 2,
        total_accepts: 1,
        total_rejects: 1,
        baseline_test_hard: 0.75,
        test_hard: 0.5,
        test_delta_hard: -0.25,
      },
      null,
      2,
    )}\n`,
  );
};

const writeManifests = (tempRepo, skillName, writeFile) => {
  writeFile(
    path.join(tempRepo, ".agents/skillopt-work", skillName, "adapter-manifest.json"),
    `${JSON.stringify(
      {
        target_skill: skillName,
        mode: "codex-cli-all",
        run_profile: "exploratory",
        registry_patch: { status: "ready" },
        installed_files: [".agents/tools/SkillOpt/skillopt/envs/agent_skills/rollout.py"],
      },
      null,
      2,
    )}\n`,
  );
  writeFile(
    path.join(tempRepo, ".agents/skillopt-work/adapter-manifest.json"),
    `${JSON.stringify(
      {
        target_skill: skillName,
        mode: "codex-cli-all",
        run_profile: "exploratory",
        registry_patch: { status: "ready" },
        installed_files: [".agents/tools/SkillOpt/skillopt/envs/agent_skills/rollout.py"],
        template_sources: {
          ".agents/tools/SkillOpt/skillopt/envs/agent_skills/rollout.py": {
            source: "templates/global-rollout.py",
          },
        },
      },
      null,
      2,
    )}\n`,
  );
};

export const writeStaleAuditFixture = (tempRepo, skillName, writeFile) => {
  writeFile(path.join(tempRepo, "package.json"), "{}\n");
  writeFile(path.join(tempRepo, ".gitignore"), ".agents/\n");
  writeFile(
    path.join(tempRepo, ".agents/skills/skillopt-setup/SKILL.md"),
    `---
name: skillopt-setup
description: Installed stale copy used by validator.
---

# SkillOpt Setup
`,
  );
  writeFile(
    path.join(tempRepo, ".agents/tools/SkillOpt/skillopt/envs/agent_skills/rollout.py"),
    "# stale local rollout\n",
  );
  writeFile(
    path.join(tempRepo, ".agents/tools/SkillOpt/configs/agent_skills/codex-cli-all.yaml"),
    "env:\n  name: agent_skills\n",
  );
  writeFile(path.join(tempRepo, "templates/global-rollout.py"), "# stale local rollout\n");
  fs.mkdirSync(path.join(tempRepo, ".agents/tools/SkillOpt/.venv"), {
    recursive: true,
  });
  fs.mkdirSync(path.join(tempRepo, ".agents/tools/SkillOpt/.git"), {
    recursive: true,
  });
  writeFile(
    path.join(tempRepo, ".agents/skillopt-work/_readiness/codex-probe-output.txt"),
    "ignored diagnostic\n",
  );
  writeFile(
    path.join(
      tempRepo,
      ".agents/skillopt-work",
      skillName,
      "configs/agent-skills.codex-cli-all.yaml",
    ),
    "env:\n  name: agent_skills\n",
  );
  writeFile(
    path.join(tempRepo, ".agents/skillopt-work", skillName, "data/train/items.json"),
    "[]\n",
  );
  writeRunOutputs(tempRepo, skillName, writeFile);
  writeManifests(tempRepo, skillName, writeFile);
};

export const writeFreshAuditFixture = (tempRepo, skillName, writeFile) => {
  const installedAdapter = ".agents/tools/SkillOpt/skillopt/envs/agent_skills/adapter.py";
  const sourceTemplate = "templates/adapter.py";
  writeFile(path.join(tempRepo, "package.json"), "{}\n");
  writeFile(path.join(tempRepo, ".gitignore"), ".agents/\n");
  writeFile(path.join(tempRepo, sourceTemplate), "# current adapter\n");
  writeFile(path.join(tempRepo, installedAdapter), "# current adapter\n");

  const manifest = {
    target_skill: skillName,
    mode: "codex-cli-all",
    run_profile: "exploratory",
    registry_patch: { status: "ready" },
    installed_files: [installedAdapter],
    template_sources: {
      [installedAdapter]: { source: sourceTemplate },
    },
  };

  writeFile(
    path.join(tempRepo, ".agents/skillopt-work", skillName, "adapter-manifest.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
  writeFile(
    path.join(tempRepo, ".agents/skillopt-work/adapter-manifest.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
};
