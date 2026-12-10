import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fail } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { hasPython3 } from "./readiness-command.mjs";
import { validateCodexAnalysisReport } from "./analysis-isolation-assertions.mjs";
import { assertFixtureProcessExited } from "./gateway-fixture-wait.mjs";

const prepareAnalysisFixture = (tempDir, writeFile) => {
  const fakeCodex = path.join(tempDir, "fake-codex");
  const noReadCodex = path.join(tempDir, "fake-codex-no-read");
  const partialEchoCodex = path.join(tempDir, "fake-codex-partial-echo");
  const noReadChildPidFile = path.join(tempDir, "no-read-child.pid");
  const expectationsFile = path.join(tempDir, "prompt-expectations.json");
  const reportDir = path.join(tempDir, "reports");
  const promptMarker = "stdin-only-marker-7f3b2c91";
  const failureMarker = "stdin-judge-failure-marker-45a8";
  fs.mkdirSync(reportDir, { recursive: true });
  writeFile(
    fakeCodex,
    fs
      .readFileSync(new URL("analysis-fake-codex.py", import.meta.url), "utf-8")
      .replaceAll('"__QUALITY_REPORTDIR__"', JSON.stringify(reportDir))
      .replaceAll('"__QUALITY_PROMPTMARKER__"', JSON.stringify(promptMarker))
      .replaceAll('"__QUALITY_FAILUREMARKER__"', JSON.stringify(failureMarker)),
  );
  writeFile(
    noReadCodex,
    fs
      .readFileSync(new URL("analysis-no-read-codex.py", import.meta.url), "utf-8")
      .replaceAll('"__QUALITY_NOREADCHILDPIDFILE__"', JSON.stringify(noReadChildPidFile)),
  );
  writeFile(
    partialEchoCodex,
    fs.readFileSync(new URL("analysis-partial-echo-codex.py", import.meta.url), "utf-8"),
  );
  fs.chmodSync(fakeCodex, 0o755);
  fs.chmodSync(noReadCodex, 0o755);
  fs.chmodSync(partialEchoCodex, 0o755);

  const python = fs
    .readFileSync(new URL("analysis-isolation.py", import.meta.url), "utf-8")
    .replaceAll('"__QUALITY_PROMPTMARKER__"', JSON.stringify(promptMarker))
    .replaceAll('"__QUALITY_FAILUREMARKER__"', JSON.stringify(failureMarker));

  return {
    fakeCodex,
    noReadCodex,
    partialEchoCodex,
    noReadChildPidFile,
    expectationsFile,
    reportDir,
    promptMarker,
    failureMarker,
    python,
  };
};

const assertAnalysisOutput = (smoke, markers) => {
  if (smoke.status !== 0) {
    fail(
      `Codex judge/reflector isolation smoke failed: ${smoke.status}\n${smoke.stdout}\n${smoke.stderr}`,
    );
  }

  const output = [smoke.stdout, smoke.stderr].join("\n");

  if (markers.some((marker) => output.includes(marker))) {
    fail("Codex judge/reflector prompt leaked into subprocess logs");
  }
};

const runAnalysisFixture = (
  { root, assetRoot, tempDir },
  { python, fakeCodex, noReadCodex, expectationsFile, partialEchoCodex },
) =>
  spawnSync(
    "python3",
    [
      "-c",
      python,
      path.join(assetRoot, "evaluator.py.template"),
      path.join(assetRoot, "codex_cli_reflector.py.template"),
      fakeCodex,
      path.join(tempDir, "output"),
      noReadCodex,
      expectationsFile,
      partialEchoCodex,
    ],
    {
      cwd: root,
      env: {
        ...process.env,
        SKILLOPT_SENTINEL_SECRET: "must-not-reach-analysis-child",
        LC_ALL: "C",
        LANG: "C",
        PYTHONCOERCECLOCALE: "0",
        PYTHONUTF8: "0",
      },
      encoding: "utf-8",
      timeout: 30_000,
    },
  );

export const validateCodexJudgeAndReflectorIsolation =
  async function validateCodexJudgeAndReflectorIsolation({ root, assetRoot, writeFile }) {
    if (!hasPython3()) {
      console.warn("python3 unavailable; skipping Codex judge/reflector isolation smoke");

      return;
    }

    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "skillopt-codex-analysis-isolation-"));

    const {
      fakeCodex,
      noReadCodex,
      partialEchoCodex,
      noReadChildPidFile,
      expectationsFile,
      reportDir,
      promptMarker,
      failureMarker,
      python,
    } = prepareAnalysisFixture(tempDir, writeFile);

    try {
      const smoke = runAnalysisFixture(
        { root, assetRoot, tempDir },
        { python, fakeCodex, noReadCodex, expectationsFile, partialEchoCodex },
      );

      assertAnalysisOutput(smoke, [promptMarker, failureMarker]);

      const expectations = JSON.parse(fs.readFileSync(expectationsFile, "utf-8"));

      const reportContext = { reportDir, expectations, promptMarker, fail };

      await validateCodexAnalysisReport("judge", reportContext);
      await validateCodexAnalysisReport("reflector", reportContext);

      await assertFixtureProcessExited(
        noReadChildPidFile,
        "large no-read stdin timeout left descendant process",
        fail,
      );
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  };
