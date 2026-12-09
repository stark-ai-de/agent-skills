import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { load } from "js-yaml";

const hosts = ["codex", "claude", "cursor"];
const targetNames = hosts.map((host) => `${host}-spec-interviewer`);
const hostOnlyKeys = ["context", "agent", "model", "disable-model-invocation", "user-invocable"];

const requiredScenarioIds = [
  "known-save",
  "prior-answers",
  "native-checkpoint",
  "native-implement",
  "native-implement-fresh-context",
  "mode-toggle-only",
  "implementation-with-proposed-adr",
  "manual-exit",
  "approved-still-plan",
  "approved-after-exit",
  "prior-overwrite",
  "ambiguous-destination",
  "proposed-adr",
  "accepted-adr",
  "bounded-revision",
  "new-ambiguity",
  "chat-only",
  "outer-authority",
  "target-drift",
  "lost-context",
  "permission-denial",
  "async-pending",
  "older-host",
  "unknown-host",
  "declined-plan",
  "partial-save",
  "review-without-focus",
  "review-with-focus-presentation",
  "review-selected-reader-passage",
];

const inspectVerificationRecords = (text, compact, errors) => {
  const verification = [...text.matchAll(/^## (?:User verification|Verification checkpoint)$/gm)];

  if (verification.length !== (compact ? 0 : 1)) {
    errors.push("template must have one verification record, or none for compact output");
  }

  const approval = text.split(/^## User verification\n/m)[1]?.split(/^## /m)[0] ?? "";

  if (/^[-*] (?:Spec saved|Spec persistence|ADR persistence):/m.test(approval)) {
    errors.push("actual persistence belongs outside the approval record");
  }
};

export const inspectTemplateRecords = (text, compact = false) => {
  const errors = [];
  inspectVerificationRecords(text, compact, errors);

  const sections = [...text.matchAll(/^## (.+)$/gm)].map((match) => match[1]);
  const opening = compact ? "Goal" : "Review at a glance";

  if (sections[0] !== opening) {
    errors.push(`template must open with ${opening}`);
  }

  if (compact && sections.includes("Review at a glance")) {
    errors.push("compact template uses Goal as its only review opening");
  }

  if (new Set(sections).size !== sections.length) {
    errors.push("duplicate top-level template section");
  }

  return errors;
};

export function inspectPortableMetadata(data) {
  return hostOnlyKeys
    .filter((key) => Object.hasOwn(data, key))
    .map((key) => `host-only frontmatter: ${key}`);
}

function filesUnder(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);

    return entry.isDirectory() ? filesUnder(file) : [file];
  });
}

export function inspectCodexVisualContract(skill, adapter) {
  const errors = [];

  for (const [text, pattern, message] of [
    [skill, /optional native interactive visualizations/i, "optional visualization entry"],
    [adapter, /current host.*(?:callable|exposed)/i, "current host capability"],
    [adapter, /complete.*(?:text|conversation)/i, "complete text fallback"],
    [adapter, /host-delivered.*(?:click|selection)/i, "trusted user action"],
    [adapter, /silence.*(?:preselected|timeout)/i, "pending input boundary"],
    [adapter, /(?:never|do not).*Plan.*(?:write|persist)/i, "plan no-write boundary"],
    [adapter, /(?:unknown|unverified).*render/i, "render verification boundary"],
  ]) {
    if (!pattern.test(text)) {
      errors.push(message);
    }
  }

  return errors;
}

function inspectLifecycleContracts(root) {
  const errors = [];

  const lifecycles = hosts.map((host) => {
    const dir = path.join(root, "skills", `${host}-operations`, `${host}-spec-interviewer`);

    return fs.readFileSync(path.join(dir, "references/workflow-details.md"), "utf-8");
  });

  if (new Set(lifecycles).size !== 1) {
    errors.push("interviewer shared lifecycle copies have drifted");
  }

  for (const [index, lifecycle] of lifecycles.entries()) {
    if (!/^### Save and implement$/mu.test(lifecycle) || !/^### Save only$/mu.test(lifecycle)) {
      errors.push(
        `${targetNames[index]}: missing distinct implementation and save-only completion paths`,
      );
    }
  }

  return errors;
}

const inspectLocalReferences = (text, { file, fileRel, dir }, errors) => {
  for (const match of text.matchAll(/\[[^\]]*\]\((?<reference>[^\s)]+\.md)(?:#[^)]*)?\)/gu)) {
    if (/^https?:/u.test(match.groups.reference)) {
      continue;
    }

    const destination = path.resolve(path.dirname(file), match.groups.reference);

    if (!destination.startsWith(`${dir}${path.sep}`) || !fs.existsSync(destination)) {
      errors.push(`${fileRel}: unresolved or non-local skill reference ${match.groups.reference}`);
    }
  }
};

export function validateInterviewerContracts(root) {
  const errors = inspectLifecycleContracts(root);

  for (const host of hosts) {
    const dir = path.join(root, "skills", `${host}-operations`, `${host}-spec-interviewer`);
    const rel = path.relative(root, dir);
    const skill = fs.readFileSync(path.join(dir, "SKILL.md"), "utf-8");

    try {
      const metadata = load(skill.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? "") ?? {};
      errors.push(...inspectPortableMetadata(metadata).map((error) => `${rel}: ${error}`));
    } catch (error) {
      errors.push(`${rel}: invalid metadata: ${error.message}`);
    }

    if (host === "codex") {
      const adapter = fs.readFileSync(path.join(dir, "references/host-adapters.md"), "utf-8");
      errors.push(...inspectCodexVisualContract(skill, adapter).map((e) => `${rel}: ${e}`));
    }

    for (const file of filesUnder(dir).filter((file) => file.endsWith(".md"))) {
      const text = fs.readFileSync(file, "utf-8");
      const fileRel = path.relative(root, file);

      if (/spec-template\.(?:compact|standard|deep)\.md$/.test(file)) {
        errors.push(
          ...inspectTemplateRecords(text, file.endsWith("compact.md")).map(
            (error) => `${fileRel}: ${error}`,
          ),
        );
      }

      inspectLocalReferences(text, { file, fileRel, dir }, errors);
    }
  }

  const matrixPath = path.join(root, "skill-evals/codex-spec-interviewer/approval-scenarios.json");

  try {
    const matrix = JSON.parse(fs.readFileSync(matrixPath, "utf-8"));

    if (
      matrix.schema_version !== 1 ||
      JSON.stringify(matrix.targets) !== JSON.stringify(targetNames)
    ) {
      errors.push(
        "interviewer scenario matrix must target all three runtime variants with schema 1",
      );
    }

    const ids = new Set();

    for (const scenario of matrix.cases ?? []) {
      if (!scenario.id || ids.has(scenario.id)) {
        errors.push("interviewer scenario IDs must be present and unique");
      }
      ids.add(scenario.id);

      for (const key of ["context", "prompt", "answer_card"]) {
        if (typeof scenario[key] !== "string" || !scenario[key].trim()) {
          errors.push(`${scenario.id}: missing ${key}`);
        }
      }

      for (const key of ["required", "forbidden"]) {
        if (
          !Array.isArray(scenario[key]) ||
          !scenario[key].length ||
          scenario[key].some((item) => typeof item !== "string" || !item.trim())
        ) {
          errors.push(`${scenario.id}: missing outcome observations in ${key}`);
        }
      }
    }

    for (const id of requiredScenarioIds) {
      if (!ids.has(id)) {
        errors.push(`interviewer scenario inventory missing ${id}`);
      }
    }
  } catch (error) {
    errors.push(`interviewer scenario inventory invalid: ${error.message}`);
  }

  return errors;
}

export function testInterviewerContractChecks() {
  assert.ok(inspectCodexVisualContract("", "").length >= 7);
  assert.deepEqual(
    inspectCodexVisualContract(
      "optional native interactive visualizations",
      "current host has callable interface; complete text fallback; host-delivered click; silence or preselected option; never persist in Plan or write; unknown render",
    ),
    [],
  );

  const valid =
    "## Review at a glance\n\n## User verification\n\n- Reviewed revision:\n\n## Artifact plan\n\n- Spec persistence: pending\n";

  assert.deepEqual(inspectTemplateRecords(valid), []);
  assert.notDeepEqual(inspectTemplateRecords(valid.replace("## Review at a glance\n\n", "")), []);
  assert.notDeepEqual(inspectTemplateRecords(`## Goal\n\n${valid}`), []);
  assert.deepEqual(inspectTemplateRecords("## Goal\n\nA small task.\n", true), []);
  assert.notDeepEqual(inspectTemplateRecords("## Goal\n\n## Review at a glance\n", true), []);
  assert.notDeepEqual(
    inspectTemplateRecords(`${valid}\n## Verification checkpoint\n\n- Spec saved: yes\n`),
    [],
  );
  assert.notDeepEqual(
    inspectTemplateRecords(valid.replace("- Reviewed revision:", "- Spec saved: yes")),
    [],
  );
  assert.notDeepEqual(inspectTemplateRecords(`${valid}\n## Artifact plan\n`), []);
  assert.deepEqual(
    inspectPortableMetadata({
      name: "sample",
      description: "Portable",
      metadata: { version: "1.0.0" },
    }),
    [],
  );

  for (const key of hostOnlyKeys) {
    assert.notDeepEqual(inspectPortableMetadata({ name: "sample", [key]: true }), []);
  }

  console.log(
    "Validated interviewer metadata/template fixtures; scenario inventory is not live behavioral proof.",
  );
}
