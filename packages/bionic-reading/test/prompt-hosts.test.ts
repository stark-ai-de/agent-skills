import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { createFallbackPrompt } from "../src/prompt.js";
import { codexProjectChecks } from "../src/hosts/codex-project.js";
import { planCodex } from "../src/hosts/codex.js";
import { planClaudeCode } from "../src/hosts/claude-code.js";
import { parseObject, setJsonProperty } from "../src/install/json.js";
import { parsePriorClaudeValue } from "../src/hosts/claude-support.js";
import { editInstructionEntry } from "../src/install/json-array-entry.js";
import { planOpenCode } from "../src/hosts/opencode.js";

const home = (): Promise<string> => mkdtemp(path.join(tmpdir(), "bionic-host-"));

test("JSON validation preserves nested keys while rejecting malformed restoration state", () => {
  const original =
    '{"outputStyle":{"__proto__":{"personal":true},"nested":[false,null,{"toString":"plain"}]},"other":true}\n';

  const settings = parseObject(original, false);
  assert.equal(JSON.stringify(settings), original.trim());
  const installed = setJsonProperty(original, "outputStyle", "stark-bionic-reading");

  const prior = parsePriorClaudeValue({
    beforeValue: { present: true, value: settings.outputStyle },
  });

  const restored = setJsonProperty(installed, "outputStyle", prior);
  assert.deepEqual(JSON.parse(restored), JSON.parse(original));
  assert.throws(
    () => parsePriorClaudeValue({ beforeValue: { present: "yes", value: "default" } }),
    /cannot be safely restored/u,
  );
});

test("fallback prompt substitutes options and retains exclusions", () => {
  const prompt = createFallbackPrompt({ prefixRatio: 0.6, minWordLength: 5 });
  assert.match(prompt, /60%/u);
  assert.match(prompt, /5 characters/u);

  for (const excluded of [
    "code",
    "paths",
    "URLs",
    "identifiers",
    "math",
    "JSON",
    "exact quotations",
    "generated or edited files",
  ]) {
    assert.match(prompt, new RegExp(excluded, "iu"));
  }

  assert.match(prompt, /best effort/iu);
});

test("Codex chooses the non-empty override and preserves outside bytes", async () => {
  const root = await home();
  await writeFile(path.join(root, "AGENTS.md"), "normal\n");
  await writeFile(path.join(root, "AGENTS.override.md"), "override\n");

  const prepared = await planCodex({
    workflow: "setup",
    target: {
      agent: "codex",
      version: "1.0.0",
      configRoot: root,
      scope: "user",
      evidence: ["explicit"],
    },
  });

  assert.equal(prepared.publicPlan.changes[0]?.target, path.join(root, "AGENTS.override.md"));
  const bytes = prepared.execution.find((operation) => operation.kind === "write-file");
  assert.ok(bytes && bytes.kind === "write-file");
  assert.match(bytes.after.toString("utf-8"), /^override\n/u);
  assert.match(bytes.after.toString("utf-8"), /stark-ai:bionic-reading:start schema=1/u);
});

test("Codex rejects malformed managed markers", async () => {
  const root = await home();
  await writeFile(
    path.join(root, "AGENTS.md"),
    "<!-- stark-ai:bionic-reading:start schema=1 -->\n",
  );

  const prepared = await planCodex({
    workflow: "setup",
    target: {
      agent: "codex",
      version: "1.0.0",
      configRoot: root,
      scope: "user",
      evidence: ["explicit"],
    },
  });

  assert.equal(prepared.publicPlan.conflicts[0]?.code, "malformed-markers");
  assert.equal(prepared.execution.length, 0);
});

test("Claude refuses to replace a user-selected output style", async () => {
  const root = await home();
  await writeFile(path.join(root, "settings.json"), '{"outputStyle":"terse","other":true}\n');

  const prepared = await planClaudeCode({
    workflow: "setup",
    target: {
      agent: "claude-code",
      version: "1.0.0",
      configRoot: root,
      scope: "user",
      evidence: ["explicit"],
    },
  });

  assert.equal(prepared.publicPlan.conflicts[0]?.code, "style-conflict");
  assert.equal(prepared.execution.length, 0);
});

test("OpenCode adds an owned prompt without removing comments or CLAUDE fallback", async () => {
  const root = await home();
  await mkdir(root, { recursive: true });
  await writeFile(
    path.join(root, "opencode.jsonc"),
    '{\n  // retain\n  "instructions": ["existing.md"]\n}\n',
  );
  await writeFile(path.join(root, "CLAUDE.md"), "keep me\n");

  const prepared = await planOpenCode({
    workflow: "setup",
    target: {
      agent: "opencode",
      version: "1.0.0",
      configRoot: root,
      scope: "user",
      evidence: ["explicit"],
    },
  });

  const config = prepared.execution.find(
    (operation) => operation.kind === "write-file" && operation.path.endsWith("opencode.jsonc"),
  );

  assert.ok(config && config.kind === "write-file");
  assert.match(config.after.toString("utf-8"), /\/\/ retain/u);
  assert.match(config.after.toString("utf-8"), /existing\.md/u);
  assert.equal(await readFile(path.join(root, "CLAUDE.md"), "utf-8"), "keep me\n");
});

test("default prompt matches the offline asset and examples follow the selected options", async () => {
  const asset = new URL("../assets/fallback-prompt.md", import.meta.url);
  const template = await readFile(asset, "utf-8");
  assert.equal(createFallbackPrompt(), template.trimEnd());
  const custom = createFallbackPrompt({ prefixRatio: 0.6, minWordLength: 8 });
  assert.match(custom, /for example: reading and \*\*prefer\*\*ence/u);
  const long = createFallbackPrompt({ prefixRatio: 0.45, minWordLength: 15 });
  assert.match(long, /for example: reading and preference/u);
});

test("Codex diagnosis identifies project precedence and the personal byte budget", async () => {
  const profile = await home();
  const project = await home();
  const nested = path.join(project, "inner");
  await mkdir(path.join(project, ".git"));
  await mkdir(path.join(project, ".codex"));
  await mkdir(nested);
  await writeFile(path.join(project, ".codex", "config.toml"), "# private project settings");
  await writeFile(
    path.join(profile, "config.toml"),
    'project_doc_max_bytes = 4\nmodel_instructions_file = "unused-private-name"\nproject_doc_fallback_filenames = ["OTHER.md"]\n',
  );
  await writeFile(path.join(project, "AGENTS.md"), "not selected");
  await writeFile(path.join(project, "AGENTS.override.md"), "abc");
  await writeFile(path.join(nested, "OTHER.md"), "def");
  const hints = await codexProjectChecks(profile, nested);
  const checks = hints.join("\n");
  assert.match(checks, /6 bytes.*4 bytes/u);
  assert.match(checks, /model_instructions_file/u);
  assert.match(checks, /project trust/u);
  assert.ok(checks.includes(path.join(project, "AGENTS.override.md")));
  assert.ok(checks.includes(path.join(nested, "OTHER.md")));
  assert.doesNotMatch(checks, /unused-private-name|private project settings|not selected/u);
});

for (const array of [
  "[/* before */]",
  '["keep", /* trailing, */]',
  '["one", // separator,\r\n"two" /* end */ ]',
  '[true, {"unknown": "retained"}, 12]',
]) {
  test(`OpenCode round-trips an instruction entry without changing surrounding bytes: ${array}`, () => {
    const source = `{\r\n "instructions" : ${array}, "other": 1.00\r\n}`;
    const added = editInstructionEntry(source, "/example/owned.md", false, true);
    assert.equal(editInstructionEntry(added, "/example/owned.md", true, true), source);
  });
}

test("OpenCode keeps later comments around the removed entry", () => {
  const edited = '{"instructions":["one", /* before, */ "owned" /* after, */, "two",]}';
  assert.equal(
    editInstructionEntry(edited, "owned", true, true),
    '{"instructions":["one" /* before, */  /* after, */, "two",]}',
  );
});

test("OpenCode setup refuses unowned prompt files and instruction declarations", async () => {
  const root = await home();

  const target = {
    agent: "opencode",
    configRoot: root,
    version: "2.4.2",
    scope: "user",
    evidence: ["explicit"],
  } as const;

  const prompt = path.join(root, "stark-bionic-reading.md");
  const config = path.join(root, "opencode.json");
  const request = { workflow: "setup" as const, target: { ...target, evidence: ["explicit"] } };
  await writeFile(config, JSON.stringify({ instructions: [prompt] }));
  const declaration = await planOpenCode(request);
  assert.equal(declaration.publicPlan.conflicts[0]?.target, config);
  assert.deepEqual(declaration.execution, []);
  await writeFile(config, "{}");
  await writeFile(prompt, "Personal instructions");
  const file = await planOpenCode(request);
  assert.equal(file.publicPlan.conflicts[0]?.target, prompt);
  assert.deepEqual(file.execution, []);
});

test("Claude setup and uninstall round-trip unrelated settings bytes", () => {
  for (const original of ["{}", "{\r\n  }", '{\r\n "ratio" : 1.00  \r\n}']) {
    const installed = setJsonProperty(original, "outputStyle", "stark-bionic-reading");
    assert.equal(setJsonProperty(installed, "outputStyle", undefined), original);
  }
});
