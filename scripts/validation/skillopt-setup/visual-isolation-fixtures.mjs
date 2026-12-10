import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fail } from "node:assert/strict";
import { hasPython3 } from "./readiness-command.mjs";
import { assertFixtureProcessExited } from "./gateway-fixture-wait.mjs";
import { validateVisualChildReport, validateVisualOutcome } from "./visual-rollout-assertions.mjs";

const prepareVisualIsolation = (
  { codexPackage, fakeCodex, fakeDrawio, childPidFile, childReportFile, promptMarker },
  writeFile,
) => {
  writeFile(
    path.join(codexPackage, "package.json"),
    `${JSON.stringify({ name: "@openai/codex" })}\n`,
  );
  writeFile(
    fakeCodex,
    fs
      .readFileSync(new URL("visual-isolation-codex.py", import.meta.url), "utf-8")
      .replace('"__PID__"', JSON.stringify(childPidFile))
      .replace('"__REPORT__"', JSON.stringify(childReportFile))
      .replace('"__PROMPT__"', JSON.stringify(promptMarker)),
  );
  writeFile(fakeDrawio, "#!/bin/sh\nexit 0\n");
  fs.chmodSync(fakeCodex, 0o755);
  fs.chmodSync(fakeDrawio, 0o755);

  return fs
    .readFileSync(new URL("visual-isolation-rollout.py", import.meta.url), "utf-8")
    .replace('"__PROMPT__"', JSON.stringify(promptMarker));
};

const runVisualIsolation = (python, { root, binDir, assetRoot, tempDir, fakeCodex }) =>
  spawnSync("python3", ["-c", python], {
    cwd: root,
    env: {
      ...process.env,
      PATH: `${binDir}${path.delimiter}${process.env.PATH || ""}`,
      ROLLOUT_TEMPLATE: path.join(assetRoot, "rollout.py.template"),
      TEST_ROOT: tempDir,
      FAKE_CODEX: fakeCodex,
      SKILLOPT_SENTINEL_SECRET: "must-not-reach-child",
      LC_ALL: "C",
      LANG: "C",
      PYTHONCOERCECLOCALE: "0",
      PYTHONUTF8: "0",
    },
    encoding: "utf-8",
    timeout: 30_000,
  });

export const validateVisualRolloutReadIsolation =
  async function validateVisualRolloutReadIsolation({ root, assetRoot, writeFile }) {
    if (!hasPython3()) {
      console.warn("python3 unavailable; skipping SkillOpt visual read-isolation smoke");

      return;
    }

    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "skillopt-visual-isolation-"));
    const binDir = path.join(tempDir, "bin");
    const codexPackage = path.join(tempDir, "codex-package");
    const fakeCodex = path.join(codexPackage, "bin", "codex");
    const childPidFile = path.join(codexPackage, "rollout-child.pid");
    const childReportFile = path.join(codexPackage, "rollout-report.json");
    const fakeDrawio = path.join(binDir, "drawio");
    const promptMarker = "stdin-only-rollout-marker-91c2e7a4";

    try {
      const python = prepareVisualIsolation(
        {
          codexPackage,
          fakeCodex,
          fakeDrawio,
          childPidFile,
          childReportFile,
          promptMarker,
        },
        writeFile,
      );

      const smokeStarted = Date.now();

      const smoke = runVisualIsolation(python, { root, binDir, assetRoot, tempDir, fakeCodex });

      const parsed = validateVisualOutcome(smoke, { promptMarker, smokeStarted, fail });

      validateVisualChildReport(parsed, JSON.parse(fs.readFileSync(childReportFile, "utf-8")), {
        promptMarker,
        codexPackage,
        stdout: smoke.stdout,
        fail,
      });

      await assertFixtureProcessExited(
        childPidFile,
        "successful visual rollout left descendant process",
        fail,
      );
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  };
