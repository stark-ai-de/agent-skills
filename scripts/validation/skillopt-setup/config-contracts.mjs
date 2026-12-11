import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const configFiles = {
  "codex-cli-all config": "config.codex-cli-all.yaml",
  "hybrid config": "config.hybrid-codex-target.yaml",
  "native-provider config": "config.native-provider.yaml",
};

const sharedExpectations = [
  "split_dir: <split-dir>",
  "visual_eval_policy: <visual-eval-policy>",
  "tool_rollout_for_visual_assertions: true",
  "require_drawio_cli_for_visual_rollouts: true",
  "visual_exec_timeout: 120",
];

const modeExpectations = {
  "codex-cli-all config": [
    "run_profile: exploratory",
    "reflection_backend: codex_cli",
    "judge_backend: codex_cli",
    "target_backend: codex_exec",
    "use_slow_update: false",
    "use_meta_skill: false",
    "codex_exec_approval_policy: never",
  ],
  "hybrid config": [
    "run_profile: <run-profile>",
    "optimizer_backend: openai_chat",
    "target_backend: codex_exec",
    "use_slow_update: true",
    "use_meta_skill: true",
    "codex_exec_approval_policy: never",
  ],
  "native-provider config": [
    "optimizer_backend: openai_chat",
    "target_backend: openai_chat",
    "use_slow_update: true",
    "use_meta_skill: true",
  ],
};

const pythonTemplates = [
  "adapter.py.template",
  "codex_cli_reflector.py.template",
  "dataloader.py.template",
  "evaluator.py.template",
  "rollout.py.template",
];

const transportTemplateNames = [
  "rollout.py.template",
  "evaluator.py.template",
  "codex_cli_reflector.py.template",
];

const requiredTransportMarkers = [
  ["stdin transport", 'command.append("-")'],
  ["stdin transport", "stdin=subprocess.PIPE"],
  ["bounded transport", "BoundedProcessIO"],
  ["bounded transport", "start_bounded_process_io"],
  ["bounded transport", "redaction_snapshot"],
  ["bounded transport", "close_stopped_streams"],
  ["bounded transport", "10 * 1024 * 1024"],
  ["bounded transport", "64 * 1024"],
  ["bounded transport", "65_536"],
  ["stdin transport", '.encode("utf-8", errors="replace")'],
  ["output transport", '.decode("utf-8", errors="replace")'],
  ["stdin transport", 'errors="replace"'],
  ["prompt redaction", "[redacted-prompt]"],
  ["bounded transport", "[output truncated; retained tail]"],
];

const forbiddenTransportMarkers = [
  ["stdin transport", "stdin=subprocess.DEVNULL"],
  ["stdin transport", "command.append(prompt)"],
  ["bounded transport", "process.communicate("],
  ["stdin transport", "command.append(self._judge_prompt"],
];

const transportRegressionFixtures = [
  ["prompt-fragment redaction", "prompt-redaction.py"],
  ["repeated prompt-echo redaction", "repeated-prompt-redaction.py"],
  ["bounded subprocess capture", "bounded-subprocess-capture.py"],
];

export const validateConfigContracts = (assetRoot, assertIncludes) => {
  const values = new Map(
    Object.entries(configFiles).map(([name, file]) => [
      name,
      fs.readFileSync(path.join(assetRoot, file), "utf-8"),
    ]),
  );

  for (const needle of modeExpectations["codex-cli-all config"]) {
    assertIncludes("codex-cli-all config", values.get("codex-cli-all config"), needle);
  }

  for (const [name, text] of values) {
    for (const needle of sharedExpectations) {
      assertIncludes(name, text, needle);
    }
  }

  for (const name of ["hybrid config", "native-provider config"]) {
    for (const needle of modeExpectations[name]) {
      assertIncludes(name, values.get(name), needle);
    }
  }
};

export const validateDataloaderSetupBoundary = function validateDataloaderSetupBoundary({
  assetRoot,
  hasPython3,
  run,
}) {
  if (!hasPython3()) {
    return;
  }

  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "skillopt-dataloader-boundary-"));

  try {
    run("SkillOpt dataloader setup boundary regression", "python3", [
      "-c",
      fs.readFileSync(new URL("dataloader-setup-boundary.py", import.meta.url), "utf-8"),
      path.join(assetRoot, "dataloader.py.template"),
      temp,
    ]);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
};

export const validatePythonTemplates = function validatePythonTemplates({
  assetRoot,
  assertFile,
  assertIncludes,
  assertNotIncludes,
  hasPython3,
  run,
}) {
  const files = pythonTemplates.map((name) => path.join(assetRoot, name));

  for (const file of files) {
    assertFile(file);
  }

  for (const templateName of transportTemplateNames) {
    const source = fs.readFileSync(path.join(assetRoot, templateName), "utf-8");

    for (const [label, expected] of requiredTransportMarkers) {
      assertIncludes(`${templateName} ${label}`, source, expected);
    }

    for (const [label, forbidden] of forbiddenTransportMarkers) {
      assertNotIncludes(`${templateName} ${label}`, source, forbidden);
    }
  }

  if (!hasPython3()) {
    console.warn("python3 unavailable; skipping SkillOpt Python template parse check");

    return;
  }

  run("SkillOpt Python template parse", "python3", [
    "-c",
    "import ast, pathlib, sys\nfor p in sys.argv[1:]:\n    ast.parse(pathlib.Path(p).read_text(encoding='utf-8'), filename=p)\n",
    ...files,
  ]);

  const transportTemplates = transportTemplateNames.map((name) => path.join(assetRoot, name));

  for (const [label, fixture] of transportRegressionFixtures) {
    run(`SkillOpt ${label} regression`, "python3", [
      "-c",
      fs.readFileSync(new URL(fixture, import.meta.url), "utf-8"),
      ...transportTemplates,
    ]);
  }

  const evaluator = path.join(assetRoot, "evaluator.py.template");
  run("SkillOpt Markdown-escaped visual glob regression", "python3", [
    "-c",
    "import runpy, sys\nmodule = runpy.run_path(sys.argv[1])\nresult = module['_match_visual_assertion']([{'path': 'result.png'}], r'artifact_exists: \\*.png')\nassert result['passed'], result\n",
    evaluator,
  ]);
  run("SkillOpt hard-gate semantic merge regression", "python3", [
    "-c",
    fs.readFileSync(new URL("visual-hard-gates.py", import.meta.url), "utf-8"),
    evaluator,
  ]);
};
