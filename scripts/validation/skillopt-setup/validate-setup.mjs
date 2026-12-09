import {
  validateCodexAnalysisReport,
  validateGatewayInvocation,
} from "./analysis-isolation-assertions.mjs";
import { validateVisualChildReport, validateVisualOutcome } from "./visual-rollout-assertions.mjs";
import { validateTimeoutOutcome } from "./rollout-timeout-assertions.mjs";
import { validateProviderTargetRollout } from "./provider-rollout-assertions.mjs";
import { validateNoPrivatePayload, walk } from "./private-payload-validation.mjs";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

import {
  validateGatewayEarlyExitStdinSafety,
  validateGatewaySpawnFailureRedaction,
} from "./gateway-failure-fixtures.mjs";
import { requestJson } from "./gateway-fixture-http.mjs";
import { waitForFile, waitForGateway, waitForProcessExit } from "./gateway-fixture-wait.mjs";
import { validateActiveSplitDataFloor } from "./active-split-floor.mjs";
import {
  validateLocalArtifactAudit,
  validateLocalArtifactAuditFreshGlobalCompatibility,
} from "./local-artifact-audit-tests.mjs";
import { validateAdoptionSafety } from "./adoption-safety.mjs";
import { validateBenchmarkAssertions } from "./benchmark-assertions.mjs";
import {
  validateConfigContracts,
  validateDataloaderSetupBoundary,
  validatePythonTemplates,
} from "./config-contracts.mjs";
import { validateEndpointProbeRedaction } from "./endpoint-probe-fixtures.mjs";
import { validateGatewayConfigHardening } from "./gateway-config-rejections.mjs";
import { validateGatewayOwnershipGuidance } from "./gateway-guidance.mjs";
import { validateProviderSpecificReadiness } from "./provider-readiness.mjs";
import { createReadinessRunner } from "./readiness-command.mjs";
import { validateStaleAdapterManifestBlocksTraining } from "./stale-adapter-manifest.mjs";
import { validateGroupedSplitsAndTextOnlyMembership } from "./grouped-split-membership.mjs";
import { validateNoneVisualAssertionsIgnored } from "./visual-split-membership.mjs";
import { validateGroupedSplitFloorsAndNumericArgs } from "./grouped-split-floors.mjs";
import { validateWrappedExpectedBehaviorSplit } from "./wrapped-behavior-fixture.mjs";
import { validateTextOnlySplitExistsWithoutVisualAssertions } from "./text-only-split-fixtures.mjs";
import { validateVisualPermissionCapabilityGate } from "./visual-capability-tests.mjs";
import { validateNativeStencilAssertionEvidence } from "./native-stencil-evidence.mjs";
import { validateLiveAdapterPatchProof } from "./live-adapter-proof.mjs";
import { validateGeneratedDataFreshnessAndRunnability } from "./dataset-freshness-tests.mjs";
import {
  validateRolloutArtifactPolicy,
  validateVisualArtifactRolloutContract,
} from "./visual-rollout-contracts.mjs";

const root = process.cwd();
const skillRoot = path.join(root, "incubator/skills/skill-maintenance/skillopt-setup");
const assetRoot = path.join(skillRoot, "assets/agent-skills-benchmark");
const { runReadinessJson, runReadinessJsonAsync } = createReadinessRunner(skillRoot);

const helperScripts = [
  "apply-skillopt-best.mjs",
  "audit-skillopt-local-artifacts.mjs",
  "check-skillopt-readiness.mjs",
  "codex-local-openai-chat-gateway.mjs",
  "prepare-local-skillopt-adapter.mjs",
  "prepare-skillopt-split.mjs",
  "probe-codex-cli.mjs",
  "probe-openai-compatible-endpoint.mjs",
  "setup-skillopt-local.mjs",
  "summarize-skillopt-run.mjs",
  "verify-skillopt-run-artifacts.mjs",
];

const fail = function fail(message) {
  throw new Error(message);
};

const assertFile = function assertFile(file) {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
    fail(`Missing file: ${path.relative(root, file)}`);
  }
};

const run = function run(name, command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: "utf-8",
    timeout: 30_000,
    ...options,
  });

  const output = `${result.stdout || ""}${result.stderr || ""}`;

  if (result.error) {
    fail(`${name}: ${result.error.message}`);
  }

  if (result.status !== 0) {
    fail(`${name}: expected exit 0, got ${result.status}\n${output}`);
  }

  return output;
};

const hasPython3 = function hasPython3() {
  const probe = spawnSync("python3", ["--version"], {
    cwd: root,
    encoding: "utf-8",
    timeout: 30_000,
  });

  return !probe.error && probe.status === 0;
};

const assertIncludes = function assertIncludes(name, text, needle) {
  if (!text.includes(needle)) {
    fail(`${name}: expected output/content to include ${JSON.stringify(needle)}`);
  }
};

const assertNotIncludes = function assertNotIncludes(name, text, needle) {
  if (text.includes(needle)) {
    fail(`${name}: unexpected content ${JSON.stringify(needle)}`);
  }
};

const assertNotMatches = function assertNotMatches(name, text, pattern, label) {
  if (pattern.test(text)) {
    fail(`${name}: unexpected ${label}`);
  }
};

const writeFile = function writeFile(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, "utf-8");
};

const validateCodexJudgeAndReflectorIsolation =
  async function validateCodexJudgeAndReflectorIsolation() {
    if (!hasPython3()) {
      console.warn("python3 unavailable; skipping Codex judge/reflector isolation smoke");

      return;
    }

    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "skillopt-codex-analysis-isolation-"));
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

    try {
      const smoke = spawnSync(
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

      if (smoke.status !== 0) {
        fail(
          `Codex judge/reflector isolation smoke failed: ${smoke.status}\n${smoke.stdout}\n${smoke.stderr}`,
        );
      }

      if (
        `${smoke.stdout || ""}\n${smoke.stderr || ""}`.includes(promptMarker) ||
        `${smoke.stdout || ""}\n${smoke.stderr || ""}`.includes(failureMarker)
      ) {
        fail("Codex judge/reflector prompt leaked into subprocess logs");
      }

      const expectations = JSON.parse(fs.readFileSync(expectationsFile, "utf-8"));

      const reportContext = { reportDir, expectations, promptMarker, fail };

      await validateCodexAnalysisReport("judge", reportContext);
      await validateCodexAnalysisReport("reflector", reportContext);

      await waitForFile(noReadChildPidFile);
      const noReadChildPid = Number(fs.readFileSync(noReadChildPidFile, "utf-8"));

      if (!Number.isInteger(noReadChildPid) || !(await waitForProcessExit(noReadChildPid))) {
        fail(`large no-read stdin timeout left descendant process ${noReadChildPid} alive`);
      }
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  };

const workspaceSeedFiles = [
  ["package.json", "{}\n"],
  ["AGENTS.md", "# Agent Instructions\n"],
  [
    "skills/codex-operations/codex-spec-interviewer/SKILL.md",
    `---
name: codex-spec-interviewer
description: Temporary skill used only by the SkillOpt validator.
---

# Codex Spec Interviewer
`,
  ],
  ["skills/codex-operations/codex-spec-interviewer/references/spec-rubric.md", "# Spec Rubric\n"],
  [
    "skills/codex-operations/codex-spec-interviewer/assets/spec-template.standard.md",
    "# Standard Spec\n",
  ],
  ["skills/codex-operations/codex-spec-interviewer/agents/spec-agent.md", "# Spec Agent\n"],
  ["skills/codex-operations/codex-spec-interviewer/scripts/helper.mjs", "console.log('helper');\n"],
  ["skill-evals/codex-spec-interviewer/fixtures/input.md", "# Fixture\n"],
];

const validateRolloutWorkspaceSeedingContract = function validateRolloutWorkspaceSeedingContract() {
  if (!hasPython3()) {
    console.warn("python3 unavailable; skipping SkillOpt rollout workspace seeding smoke");

    return;
  }

  const tempRepo = fs.mkdtempSync(path.join(os.tmpdir(), "skillopt-rollout-seed-"));
  const workspace = path.join(tempRepo, "rollout-workspace");
  const template = path.join(assetRoot, "rollout.py.template");

  try {
    for (const [relative, content] of workspaceSeedFiles) {
      writeFile(path.join(tempRepo, relative), content);
    }

    const python = fs.readFileSync(new URL("rollout-workspace-seed.py", import.meta.url), "utf-8");

    const seed = spawnSync("python3", ["-c", python], {
      cwd: tempRepo,
      env: {
        ...process.env,
        ROLLOUT_TEMPLATE: template,
        ROLLOUT_WORKSPACE: workspace,
      },
      encoding: "utf-8",
      timeout: 30_000,
    });

    if (seed.status !== 0) {
      fail(
        `rollout workspace seeding smoke failed: ${seed.status}\n${seed.stdout}\n${seed.stderr}`,
      );
    }

    const parsed = JSON.parse(seed.stdout);

    const seededFiles = new Set(parsed.files);

    const missingFile = [
      "agents/spec-agent.md",
      "assets/spec-template.standard.md",
      "fixtures/input.md",
      "references/spec-rubric.md",
      "scripts/helper.mjs",
    ].find((file) => !seededFiles.has(file));

    if (missingFile) {
      fail(`rollout workspace seeding did not copy ${missingFile}: ${seed.stdout}`);
    }

    for (const needle of [
      "./agents/ from the target skill package",
      "./assets/ from the target skill package",
      "./references/ from the target skill package",
      "./scripts/ from the target skill package",
      "./fixtures/input.md copied from skill-evals/codex-spec-interviewer/fixtures/input.md",
    ]) {
      assertIncludes("rollout workspace seeding note", parsed.note, needle);
    }

    const outsideFixture = path.join(
      path.dirname(tempRepo),
      `${path.basename(tempRepo)}-outside.md`,
    );

    writeFile(outsideFixture, "outside\n");

    const symlinkFixture = path.join(
      tempRepo,
      "skill-evals/codex-spec-interviewer/fixtures/symlink.md",
    );

    fs.symlinkSync(outsideFixture, symlinkFixture);

    const fixturePolicyPython = fs.readFileSync(
      new URL("rollout-fixture-policy.py", import.meta.url),
      "utf-8",
    );

    const fixturePolicy = spawnSync("python3", ["-c", fixturePolicyPython], {
      cwd: tempRepo,
      env: { ...process.env, ROLLOUT_TEMPLATE: template },
      encoding: "utf-8",
      timeout: 30_000,
    });

    fs.rmSync(outsideFixture, { force: true });

    if (fixturePolicy.status !== 0) {
      fail(
        `rollout fixture containment smoke failed: ${fixturePolicy.status}\n${fixturePolicy.stdout}\n${fixturePolicy.stderr}`,
      );
    }

    const rejectedFixtures = JSON.parse(fixturePolicy.stdout);

    if (rejectedFixtures.length !== 3) {
      fail(
        `rollout fixture containment accepted an absolute, parent, or symlink path: ${fixturePolicy.stdout}`,
      );
    }

    writeFile(
      path.join(tempRepo, "incubator/skills/codex-operations/codex-spec-interviewer/SKILL.md"),
      `---
name: codex-spec-interviewer
description: Duplicate skill used only by the SkillOpt validator.
---

# Duplicate
`,
    );

    const ambiguous = spawnSync("python3", ["-c", python], {
      cwd: tempRepo,
      env: {
        ...process.env,
        ROLLOUT_TEMPLATE: template,
        ROLLOUT_WORKSPACE: path.join(tempRepo, "ambiguous-workspace"),
      },
      encoding: "utf-8",
      timeout: 30_000,
    });

    if (ambiguous.status !== 0) {
      fail(
        `rollout ambiguous workspace seeding smoke failed: ${ambiguous.status}\n${ambiguous.stdout}\n${ambiguous.stderr}`,
      );
    }

    const ambiguousParsed = JSON.parse(ambiguous.stdout);
    assertIncludes(
      "ambiguous rollout workspace seeding note",
      ambiguousParsed.note,
      "Multiple target skill packages named 'codex-spec-interviewer' were found",
    );
    assertIncludes(
      "ambiguous rollout workspace seeding note",
      ambiguousParsed.note,
      "Cannot seed rollout helpers safely.",
    );
  } finally {
    fs.rmSync(tempRepo, { recursive: true, force: true });
  }
};

const validateVisualRolloutReadIsolation = async function validateVisualRolloutReadIsolation() {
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
  const template = path.join(assetRoot, "rollout.py.template");
  const promptMarker = "stdin-only-rollout-marker-91c2e7a4";

  try {
    writeFile(
      path.join(codexPackage, "package.json"),
      `${JSON.stringify({ name: "@openai/codex" })}\n`,
    );
    writeFile(
      fakeCodex,
      `#!/usr/bin/env python3
import hashlib
import json
import os
import pathlib
import subprocess
import sys

args = sys.argv[1:]
prompt_bytes = sys.stdin.buffer.read()
prompt = prompt_bytes.decode("utf-8", errors="strict")
output_index = args.index("--output-last-message")
pathlib.Path(args[output_index + 1]).write_text("VISUAL_ISOLATION_READY\\n", encoding="utf-8")
helper = subprocess.Popen(
    [sys.executable, "-c", "import signal,time; signal.signal(signal.SIGTERM, lambda *_: None); time.sleep(3600)"],
)
pathlib.Path(${JSON.stringify(childPidFile)}).write_text(str(helper.pid), encoding="utf-8")
pathlib.Path(${JSON.stringify(childReportFile)}).write_text(json.dumps({
    "args": args,
    "environment_keys": sorted(os.environ),
    "stdin_bytes": len(prompt_bytes),
    "stdin_sha256": hashlib.sha256(prompt_bytes).hexdigest(),
    "stdin_has_marker": ${JSON.stringify(promptMarker)} in prompt,
}), encoding="utf-8")
sys.stdout.buffer.write(b"child-stdout-prefix\\n" + prompt_bytes + b"\\nchild-stdout-suffix\\n")
sys.stderr.buffer.write(b"child-stderr-prefix\\n" + prompt_bytes + b"\\nchild-stderr-suffix\\n")
`,
    );
    writeFile(fakeDrawio, "#!/bin/sh\nexit 0\n");
    fs.chmodSync(fakeCodex, 0o755);
    fs.chmodSync(fakeDrawio, 0o755);

    const python = `
import hashlib
import json
import os
import runpy
from pathlib import Path

module = runpy.run_path(os.environ["ROLLOUT_TEMPLATE"])
prompt_marker = ${JSON.stringify(promptMarker)}
unicode_suffix = "Gr\\u00fc\\u00dfe \\U0001f44b"
artifact_workspace = Path(os.environ["TEST_ROOT"]) / "artifact-workspace"
artifact_workspace.mkdir()
(artifact_workspace / "genuine.svg").write_text(
    '<svg xmlns="http://www.w3.org/2000/svg"><text>safe</text></svg>',
    encoding="utf-8",
)
outside = Path(os.environ["TEST_ROOT"]) / "outside.svg"
outside.write_text('<svg xmlns="http://www.w3.org/2000/svg"><text>outside</text></svg>', encoding="utf-8")
(artifact_workspace / "leak.svg").symlink_to(outside)

rollout = module["AgentSkillsRollout"]({
    "codex_exec_path": os.environ["FAKE_CODEX"],
    "tool_rollout_for_visual_assertions": True,
    "require_drawio_cli_for_visual_rollouts": True,
    "visual_exec_timeout": 10,
})
rollout_globals = rollout.run.__globals__
real_process_io = rollout_globals["BoundedProcessIO"]
transport = {}

class RecordingProcessIO(real_process_io):
    def __init__(self, process, prompt, *args, **kwargs):
        encoded = str(prompt or "").encode("utf-8", errors="replace")
        transport["stdin_bytes"] = len(encoded)
        transport["stdin_sha256"] = hashlib.sha256(encoded).hexdigest()
        super().__init__(process, prompt, *args, **kwargs)

rollout_globals["BoundedProcessIO"] = RecordingProcessIO
try:
    outcome = rollout.run(
        {
            "id": "visual-isolation-smoke",
            "skill_name": "missing-test-skill",
            "prompt": prompt_marker + ":" + unicode_suffix + ":" + ("r" * (140 * 1024)),
            "fixtures": [],
            "visual_assertions": ["artifact_exists: *.svg"],
        },
        "# Test Skill",
    )
finally:
    rollout_globals["BoundedProcessIO"] = real_process_io
print(json.dumps({
    "outcome": outcome,
    "transport": transport,
    "artifact_paths": [item["path"] for item in module["collect_artifacts"](artifact_workspace)],
}))
`;

    const smokeStarted = Date.now();

    const smoke = spawnSync("python3", ["-c", python], {
      cwd: root,
      env: {
        ...process.env,
        PATH: `${binDir}${path.delimiter}${process.env.PATH || ""}`,
        ROLLOUT_TEMPLATE: template,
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

    if (smoke.status !== 0) {
      fail(
        `visual rollout read-isolation smoke failed: ${smoke.status}\n${smoke.stdout}\n${smoke.stderr}`,
      );
    }

    if (`${smoke.stdout || ""}\n${smoke.stderr || ""}`.includes(promptMarker)) {
      fail("target rollout prompt leaked into subprocess logs");
    }

    if (Date.now() - smokeStarted > 5000) {
      fail("successful visual rollout waited for an inherited helper pipe timeout");
    }

    const parsed = JSON.parse(smoke.stdout);
    const { outcome } = parsed;

    validateVisualOutcome(outcome, fail);

    const childReport = JSON.parse(fs.readFileSync(childReportFile, "utf-8"));
    validateVisualChildReport(parsed, childReport, {
      promptMarker,
      codexPackage,
      stdout: smoke.stdout,
      fail,
    });

    await waitForFile(childPidFile);
    const childPid = Number(fs.readFileSync(childPidFile, "utf-8"));

    if (!Number.isInteger(childPid) || !(await waitForProcessExit(childPid))) {
      fail(`successful visual rollout left descendant process ${childPid} alive`);
    }
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
};

const validateRolloutTimeoutPromptRedaction = function validateRolloutTimeoutPromptRedaction() {
  if (!hasPython3()) {
    console.warn("python3 unavailable; skipping rollout timeout prompt-redaction smoke");

    return;
  }

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "skillopt-timeout-redaction-"));
  const codexPackage = path.join(tempDir, "codex-package");
  const fakeCodex = path.join(codexPackage, "bin", "codex");
  const taskMarker = "TASK-71f0e9";
  const skillMarker = "SKILL-32ac47";
  const resourceMarker = "RESOURCE-885bd1";

  try {
    writeFile(
      path.join(codexPackage, "package.json"),
      `${JSON.stringify({ name: "@openai/codex" })}\n`,
    );
    writeFile(
      fakeCodex,
      `#!/usr/bin/env python3
import sys
import time

prompt = sys.stdin.read()
for marker in (${JSON.stringify(taskMarker)}, ${JSON.stringify(skillMarker)}, ${JSON.stringify(resourceMarker)}):
    assert marker in prompt, marker
sys.stdout.write("stdout-diagnostic:" + ${JSON.stringify(taskMarker)}[:1] + ":" + ${JSON.stringify(skillMarker)}[:5])
sys.stdout.flush()
sys.stderr.write("stderr-diagnostic:" + ${JSON.stringify(resourceMarker)}[3:10])
sys.stderr.flush()
time.sleep(3600)
`,
    );
    fs.chmodSync(fakeCodex, 0o755);

    const python = `
import json
import os
import runpy
import shutil
from pathlib import Path

module = runpy.run_path(os.environ["ROLLOUT_TEMPLATE"])
rollout_globals = module["AgentSkillsRollout"].run.__globals__
rollout_globals["seed_workspace"] = lambda workspace, case, skill_name: "seeded helper note"
rollout_globals["provider_resource_snapshot"] = lambda workspace: ${JSON.stringify(resourceMarker)} + " resource snapshot body"
rollout = module["AgentSkillsRollout"]({
    "codex_exec_path": os.environ["FAKE_CODEX"],
    "exec_timeout": 1,
    "tool_rollout_for_visual_assertions": False,
})
outcome = rollout.run(
    {
        "id": "timeout-partial-echo",
        "skill_name": "test-skill",
        "prompt": ${JSON.stringify(taskMarker)} + " task body",
        "fixtures": [],
        "visual_assertions": [],
    },
    "# Skill\\n\\n" + ${JSON.stringify(skillMarker)} + " skill body",
)
preserved = outcome.get("workspace_preserved")
if preserved and Path(preserved).is_dir():
    shutil.rmtree(preserved)
print(json.dumps(outcome))
`;

    const smoke = spawnSync("python3", ["-c", python], {
      cwd: root,
      env: {
        ...process.env,
        ROLLOUT_TEMPLATE: path.join(assetRoot, "rollout.py.template"),
        FAKE_CODEX: fakeCodex,
      },
      encoding: "utf-8",
      timeout: 30_000,
    });

    if (smoke.status !== 0) {
      fail(
        `rollout timeout prompt-redaction smoke failed: ${smoke.status}\n${smoke.stdout}\n${smoke.stderr}`,
      );
    }

    const outcome = JSON.parse(smoke.stdout);

    validateTimeoutOutcome(outcome, {
      stdout: smoke.stdout,
      taskMarker,
      skillMarker,
      resourceMarker,
      fail,
    });
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
};

const validateGatewaySmoke = async function validateGatewaySmoke() {
  const gateway = path.join(skillRoot, "scripts/codex-local-openai-chat-gateway.mjs");
  assertFile(gateway);
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "skillopt-gateway-smoke-"));
  const fakeCodex = path.join(tempDir, "fake-codex.mjs");
  const configPath = path.join(tempDir, "gateway-config.json");
  const workspace = path.join(tempDir, "workspace");
  const sharedWorkspace = path.join(tempDir, "shared-workspace");
  const authHeaders = { authorization: "Bearer smoke-token" };
  fs.mkdirSync(workspace, { recursive: true });
  fs.mkdirSync(sharedWorkspace, { recursive: true });
  fs.writeFileSync(
    fakeCodex,
    `#!/usr/bin/env node
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
let stdin = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  stdin += chunk;
});
process.stdin.on("end", () => {
  fs.writeFileSync(
    path.join(process.cwd(), "invocation.json"),
    JSON.stringify({ args: process.argv.slice(2), environment_keys: Object.keys(process.env).sort() }),
    "utf8",
  );
  if (stdin.includes("SPAWN_CHILD_SUCCESS")) {
    const helper = spawn(
      process.execPath,
      ["-e", "process.on('SIGTERM', () => {}); setInterval(() => {}, 1000);"],
      { stdio: "inherit" },
    );
    fs.writeFileSync(path.join(process.cwd(), "success-child.pid"), String(helper.pid), "utf8");
    const successOutputIndex = process.argv.indexOf("--output-last-message");
    if (successOutputIndex !== -1) {
      fs.writeFileSync(process.argv[successOutputIndex + 1], "SUCCESS_TREE_REAPED\\n", "utf8");
    }
    process.stdout.write(JSON.stringify({ type: "turn.completed", usage: { input_tokens: 1, output_tokens: 1 } }) + "\\n");
    setTimeout(() => process.exit(0), 20);
    return;
  }
  if (stdin.includes("SPAWN_CHILD_IGNORE_SIGTERM")) {
    const label = stdin.includes("CLIENT_ABORT") ? "abort" : "timeout";
    const helper = spawn(
      process.execPath,
      ["-e", "process.on('SIGTERM', () => {}); setInterval(() => {}, 1000);"],
      { stdio: "ignore" },
    );
    fs.writeFileSync(path.join(process.cwd(), label + "-child.pid"), String(helper.pid), "utf8");
    fs.writeFileSync(path.join(process.cwd(), label + "-parent.pid"), String(process.pid), "utf8");
    process.on("SIGTERM", () => {});
    setInterval(() => {}, 1000);
    return;
  }
  if (stdin.includes("IGNORE_SIGTERM")) {
    process.on("SIGTERM", () => {});
    setInterval(() => {}, 1000);
    return;
  }
	  const outputIndex = process.argv.indexOf("--output-last-message");
	  if (outputIndex !== -1) fs.writeFileSync(process.argv[outputIndex + 1], "SKILLOPT_ENDPOINT_READY\\n", "utf8");
	  if (stdin.includes("SPLIT_JSON_USAGE")) {
	    process.stdout.write('{"type":"turn.completed","usage":');
	    setTimeout(() => {
	      process.stdout.write('{"input_tokens":7,"output_tokens":5}}\\n');
	    }, 5);
	    return;
	  }
	  process.stdout.write(JSON.stringify({ type: "turn.completed", usage: { input_tokens: 3, output_tokens: 2 } }) + "\\n");
	});
	`,
    "utf-8",
  );
  fs.chmodSync(fakeCodex, 0o755);
  const port = 15_100 + Math.floor(Math.random() * 1000);
  fs.writeFileSync(
    configPath,
    JSON.stringify(
      {
        server: { host: "127.0.0.1", port, request_body_limit_bytes: 256 },
        codex: {
          binary: fakeCodex,
          include_usage: true,
          default_timeout_seconds: 2,
          max_timeout_seconds: 2,
          kill_grace_seconds: 1,
        },
        workspaces: {
          default: { path: workspace, allow_write: false },
          shared: { path: sharedWorkspace, allow_write: false },
        },
        models: {
          codex: {
            codex_model: "fake-codex",
            workspace: "default",
            sandbox: "read-only",
          },
          "codex-shared": {
            codex_model: "fake-codex",
            workspace: "default",
            allowed_workspaces: ["shared"],
            sandbox: "read-only",
          },
        },
      },
      null,
      2,
    ),
    "utf-8",
  );

  const child = spawn(process.execPath, [gateway, "--config", configPath], {
    cwd: root,
    env: {
      ...process.env,
      CODEX_OPENAI_GATEWAY_KEY: "smoke-token",
      SKILLOPT_SENTINEL_SECRET: "must-not-reach-gateway-child",
    },
    stdio: ["ignore", "ignore", "pipe"],
  });

  let stderr = "";
  let cleanupError = null;
  child.stderr.on("data", (chunk) => {
    stderr += chunk.toString("utf-8");
  });

  try {
    await waitForGateway(port, child);
    const healthAlias = await requestJson(port, "GET", "/v1/healthz");

    if (healthAlias.status !== 200) {
      fail(
        `gateway smoke /v1/healthz failed: ${healthAlias.status} ${JSON.stringify(healthAlias.body)}`,
      );
    }

    const unauthenticatedModels = await requestJson(port, "GET", "/v1/models");

    if (unauthenticatedModels.status !== 401) {
      fail(
        `gateway smoke unauthenticated models expected 401, got ${unauthenticatedModels.status}`,
      );
    }

    const models = await requestJson(port, "GET", "/v1/models", {
      payload: null,
      headers: authHeaders,
    });

    if (models.status !== 200 || models.body?.data?.[0]?.id !== "codex") {
      fail(`gateway smoke models failed: ${models.status} ${JSON.stringify(models.body)}`);
    }

    const chat = await requestJson(port, "POST", "/v1/chat/completions", {
      payload: {
        model: "codex",
        messages: [{ role: "user", content: "Say SKILLOPT_ENDPOINT_READY." }],
      },
      headers: authHeaders,
    });

    const content = chat.body?.choices?.[0]?.message?.content || "";

    if (chat.status !== 200 || !content.includes("SKILLOPT_ENDPOINT_READY")) {
      fail(`gateway smoke chat failed: ${chat.status} ${JSON.stringify(chat.body)}`);
    }

    const invocation = JSON.parse(
      fs.readFileSync(path.join(workspace, "invocation.json"), "utf-8"),
    );

    validateGatewayInvocation(invocation, fail);

    const deniedWorkspace = await requestJson(port, "POST", "/v1/chat/completions", {
      payload: {
        model: "codex",
        metadata: { codex: { workspace: "shared" } },
        messages: [{ role: "user", content: "hello" }],
      },
      headers: authHeaders,
    });

    if (deniedWorkspace.status !== 400) {
      fail(`gateway smoke workspace override expected 400, got ${deniedWorkspace.status}`);
    }

    const deniedProfile = await requestJson(port, "POST", "/v1/chat/completions", {
      payload: {
        model: "codex",
        metadata: { codex: { profile: "host-profile" } },
        messages: [{ role: "user", content: "hello" }],
      },
      headers: authHeaders,
    });

    if (
      deniedProfile.status !== 400 ||
      deniedProfile.body?.error?.code !== "unsupported_metadata"
    ) {
      fail(
        `gateway smoke profile override expected unsupported_metadata, got ${JSON.stringify(deniedProfile)}`,
      );
    }

    const allowedWorkspace = await requestJson(port, "POST", "/v1/chat/completions", {
      payload: {
        model: "codex-shared",
        metadata: { codex: { workspace: "shared" } },
        messages: [{ role: "user", content: "hello" }],
      },
      headers: authHeaders,
    });

    if (allowedWorkspace.status !== 200) {
      fail(`gateway smoke allowlisted workspace expected 200, got ${allowedWorkspace.status}`);
    }

    const splitJsonUsage = await requestJson(port, "POST", "/v1/chat/completions", {
      payload: {
        model: "codex",
        messages: [{ role: "user", content: "SPLIT_JSON_USAGE" }],
      },
      headers: authHeaders,
    });

    if (splitJsonUsage.body?.usage?.total_tokens !== 12) {
      fail(
        `gateway smoke split JSONL usage expected 12 total tokens, got ${JSON.stringify(splitJsonUsage.body?.usage)}`,
      );
    }

    const successfulTreeStarted = Date.now();

    const successfulTree = await requestJson(port, "POST", "/v1/chat/completions", {
      payload: {
        model: "codex",
        messages: [{ role: "user", content: "SPAWN_CHILD_SUCCESS" }],
      },
      headers: authHeaders,
    });

    if (
      successfulTree.status !== 200 ||
      !successfulTree.body?.choices?.[0]?.message?.content?.includes("SUCCESS_TREE_REAPED")
    ) {
      fail(`gateway successful process-tree smoke failed: ${JSON.stringify(successfulTree)}`);
    }

    if (Date.now() - successfulTreeStarted > 4000) {
      fail("gateway successful process-tree cleanup waited for an inherited helper pipe timeout");
    }

    const successChildPidFile = path.join(workspace, "success-child.pid");
    await waitForFile(successChildPidFile);
    const successChildPid = Number(fs.readFileSync(successChildPidFile, "utf-8"));

    if (!Number.isInteger(successChildPid) || !(await waitForProcessExit(successChildPid))) {
      fail(`gateway successful request left descendant process ${successChildPid} alive`);
    }

    const invalidCwd = await requestJson(port, "POST", "/v1/chat/completions", {
      payload: {
        model: "codex",
        metadata: { codex: { cwd_subdir: "missing" } },
        messages: [{ role: "user", content: "hello" }],
      },
      headers: authHeaders,
    });

    if (invalidCwd.status !== 400) {
      fail(`gateway smoke cwd_subdir expected 400, got ${invalidCwd.status}`);
    }

    const tooLarge = await requestJson(port, "POST", "/v1/chat/completions", {
      payload: JSON.stringify({
        model: "codex",
        messages: [{ role: "user", content: "x".repeat(512) }],
      }),
      headers: authHeaders,
    });

    if (tooLarge.status !== 413) {
      fail(`gateway smoke body limit expected 413, got ${tooLarge.status}`);
    }

    const timeout = await requestJson(port, "POST", "/v1/chat/completions", {
      payload: {
        model: "codex",
        metadata: { codex: { timeout_seconds: 1 } },
        messages: [{ role: "user", content: "SPAWN_CHILD_IGNORE_SIGTERM" }],
      },
      headers: authHeaders,
    });

    if (timeout.status !== 504) {
      fail(
        `gateway smoke timeout expected 504, got ${timeout.status} ${JSON.stringify(timeout.body)}`,
      );
    }

    const timeoutChildPidFile = path.join(workspace, "timeout-child.pid");
    await waitForFile(timeoutChildPidFile);
    const timeoutChildPid = Number(fs.readFileSync(timeoutChildPidFile, "utf-8"));

    if (!Number.isInteger(timeoutChildPid) || !(await waitForProcessExit(timeoutChildPid))) {
      fail(`gateway timeout left descendant process ${timeoutChildPid} alive`);
    }

    const abortBody = JSON.stringify({
      model: "codex",
      messages: [{ role: "user", content: "SPAWN_CHILD_IGNORE_SIGTERM CLIENT_ABORT" }],
    });

    const abortRequest = http.request(
      {
        host: "127.0.0.1",
        port,
        method: "POST",
        path: "/v1/chat/completions",
        headers: {
          ...authHeaders,
          "content-type": "application/json",
          "content-length": Buffer.byteLength(abortBody),
        },
      },
      (response) => response.resume(),
    );

    abortRequest.on("error", () => {
      // The request is deliberately aborted below.
    });
    abortRequest.write(abortBody);
    abortRequest.end();
    const abortChildPidFile = path.join(workspace, "abort-child.pid");
    await waitForFile(abortChildPidFile);
    abortRequest.destroy();
    const abortChildPid = Number(fs.readFileSync(abortChildPidFile, "utf-8"));

    if (!Number.isInteger(abortChildPid) || !(await waitForProcessExit(abortChildPid))) {
      fail(`gateway client disconnect left descendant process ${abortChildPid} alive`);
    }

    const probeScript = path.join(skillRoot, "scripts/probe-openai-compatible-endpoint.mjs");

    const probe = spawnSync(
      process.execPath,
      [
        probeScript,
        "--base-url",
        `http://127.0.0.1:${port}/v1`,
        "--model",
        "codex",
        "--api-key",
        "smoke-token",
        "--json",
      ],
      { cwd: root, encoding: "utf-8", timeout: 10_000 },
    );

    if (probe.status !== 0) {
      fail(`endpoint probe smoke failed: ${probe.status}\n${probe.stdout}\n${probe.stderr}`);
    }

    if (probe.stdout.includes("SKILLOPT_ENDPOINT_READY")) {
      fail("endpoint probe JSON leaked raw assistant content");
    }

    const probeResult = JSON.parse(probe.stdout);

    if (!probeResult.ok || probeResult.chat?.payload?.assistant_content_present !== true) {
      fail(`endpoint probe smoke returned unexpected JSON: ${probe.stdout}`);
    }
  } finally {
    for (const name of [
      "success-child.pid",
      "timeout-child.pid",
      "timeout-parent.pid",
      "abort-child.pid",
      "abort-parent.pid",
    ]) {
      const pidFile = path.join(workspace, name);

      if (!fs.existsSync(pidFile)) {
        continue;
      }

      const pid = Number(fs.readFileSync(pidFile, "utf-8"));

      if (!Number.isInteger(pid)) {
        continue;
      }

      try {
        process.kill(pid, "SIGKILL");
      } catch (error) {
        if (error?.code !== "ESRCH" && cleanupError === null) {
          cleanupError = error;
        }
      }
    }

    if (child.exitCode === null) {
      child.kill("SIGTERM");
      await once(child, "exit");
    }

    fs.rmSync(tempDir, { recursive: true, force: true });
  }

  if (cleanupError) {
    throw cleanupError;
  }

  if (/sk-[A-Za-z0-9_-]{8,}/u.test(stderr)) {
    fail("gateway smoke leaked a secret-like token to stderr");
  }
};

// Check each helper CLI and the readiness output contract.
for (const scriptName of helperScripts) {
  const script = path.join(skillRoot, "scripts", scriptName);
  assertFile(script);
  const output = run(`${scriptName} --help`, "node", [script, "--help"]);
  assertIncludes(`${scriptName} --help`, output, "Usage:");
  assertIncludes(`${scriptName} --help`, output, scriptName);
}

const readinessScript = fs.readFileSync(
  path.join(skillRoot, "scripts/check-skillopt-readiness.mjs"),
  "utf-8",
);

assertIncludes("readiness JSON flush", readinessScript, "process.exitCode =");

assertNotIncludes("readiness JSON flush", readinessScript, "process.exit(result.safe_to_setup");

validatePythonTemplates({
  assetRoot,
  assertFile,
  assertIncludes,
  assertNotIncludes,
  hasPython3,
  run,
});

validateNativeStencilAssertionEvidence({ writeFile, assertIncludes });

validateDataloaderSetupBoundary({ assetRoot, hasPython3, run });

validateRolloutArtifactPolicy({ root, assetRoot, hasPython3, run, assertNotIncludes });

validateProviderTargetRollout({ hasPython3, assetRoot, writeFile, fail });

await validateCodexJudgeAndReflectorIsolation();

validateRolloutWorkspaceSeedingContract();

await validateVisualRolloutReadIsolation();

validateRolloutTimeoutPromptRedaction();

validateConfigContracts(assetRoot, assertIncludes);

validateVisualArtifactRolloutContract(root, skillRoot, assertIncludes);

validateGatewayOwnershipGuidance(root, skillRoot, assertFile, assertIncludes);

validateBenchmarkAssertions(root, { walk, assertFile });

validateAdoptionSafety(root, skillRoot, assertIncludes);

validateNoPrivatePayload({ root, skillRoot, assertNotIncludes, assertNotMatches });

validateGatewayConfigHardening(root, skillRoot);

await validateGatewaySmoke();

await validateEndpointProbeRedaction(root, skillRoot);

await validateGatewaySpawnFailureRedaction(root, skillRoot);

await validateGatewayEarlyExitStdinSafety(root, skillRoot);

validateStaleAdapterManifestBlocksTraining({ skillRoot, assetRoot, writeFile });

validateActiveSplitDataFloor({ skillRoot, assetRoot, writeFile });

await validateProviderSpecificReadiness(assetRoot, {
  runReadinessJson,
  runReadinessJsonAsync,
  writeFile,
});

validateGeneratedDataFreshnessAndRunnability({ skillRoot, assetRoot, writeFile, runReadinessJson });

validateLiveAdapterPatchProof({ assetRoot, writeFile, run, runReadinessJson });

validateVisualPermissionCapabilityGate({ skillRoot, assetRoot, writeFile, runReadinessJson });

validateNoneVisualAssertionsIgnored({ skillRoot, writeFile });

validateGroupedSplitsAndTextOnlyMembership({ skillRoot, writeFile });

validateGroupedSplitFloorsAndNumericArgs({ skillRoot, writeFile });

validateTextOnlySplitExistsWithoutVisualAssertions({
  skillRoot,
  writeFile,
  assertFile,
  assertIncludes,
});

validateWrappedExpectedBehaviorSplit({ skillRoot, writeFile });

validateLocalArtifactAudit({ root, skillRoot, writeFile });

validateLocalArtifactAuditFreshGlobalCompatibility({ root, skillRoot, writeFile });

console.log("SkillOpt setup payload validated.");
