import { inspectScenarioInventory } from "./scenario-inventory.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { load } from "js-yaml";
import { filesUnder, inspectLocalReferences } from "./local-references.mjs";

const hosts = ["codex", "claude", "cursor"];
const targetNames = hosts.map((host) => `${host}-spec-interviewer`);
const hostOnlyKeys = ["context", "agent", "model", "disable-model-invocation", "user-invocable"];

const inspectVerificationRecords = (text, compact, errors) => {
  const verification = [...text.matchAll(/^## (?:User verification|Verification checkpoint)$/gmu)];

  if (verification.length !== (compact ? 0 : 1)) {
    errors.push("template must have one verification record, or none for compact output");
  }

  const approval = text.split(/^## User verification\n/mu)[1]?.split(/^## /mu)[0] ?? "";

  if (/^[-*] (?:Spec saved|Spec persistence|ADR persistence):/mu.test(approval)) {
    errors.push("actual persistence belongs outside the approval record");
  }
};

export const inspectTemplateRecords = (text, compact = false) => {
  const errors = [];
  inspectVerificationRecords(text, compact, errors);

  const sections = [...text.matchAll(/^## (?<section>.+)$/gmu)].map(
    (match) => match.groups.section,
  );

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

export const inspectPortableMetadata = (data) =>
  hostOnlyKeys.flatMap((key) =>
    Object.hasOwn(data, key) ? [`host-only frontmatter: ${key}`] : [],
  );

export const inspectCodexVisualContract = (skill, adapter) => {
  const errors = [];

  for (const [text, pattern, message] of [
    [skill, /optional native interactive visualizations/iu, "optional visualization entry"],
    [adapter, /current host.*(?:callable|exposed)/iu, "current host capability"],
    [adapter, /complete.*(?:text|conversation)/iu, "complete text fallback"],
    [adapter, /host-delivered.*(?:click|selection)/iu, "trusted user action"],
    [adapter, /silence.*(?:preselected|timeout)/iu, "pending input boundary"],
    [adapter, /(?:never|do not).*Plan.*(?:write|persist)/iu, "plan no-write boundary"],
    [adapter, /(?:unknown|unverified).*render/iu, "render verification boundary"],
  ]) {
    if (!pattern.test(text)) {
      errors.push(message);
    }
  }

  return errors;
};

const inspectLifecycleContracts = (root) => {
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
};

export const validateInterviewerContracts = (root) => {
  const errors = inspectLifecycleContracts(root);

  const inspectHost = (host) => {
    const dir = path.join(root, "skills", `${host}-operations`, `${host}-spec-interviewer`);
    const rel = path.relative(root, dir);
    const skill = fs.readFileSync(path.join(dir, "SKILL.md"), "utf-8");

    try {
      const metadata =
        load(skill.match(/^---\n(?<frontmatter>[\s\S]*?)\n---/u)?.groups.frontmatter ?? "") ?? {};

      errors.push(...inspectPortableMetadata(metadata).map((error) => `${rel}: ${error}`));
    } catch (error) {
      errors.push(`${rel}: invalid metadata: ${error.message}`);
    }

    if (host === "codex") {
      const adapter = fs.readFileSync(path.join(dir, "references/host-adapters.md"), "utf-8");
      errors.push(...inspectCodexVisualContract(skill, adapter).map((e) => `${rel}: ${e}`));
    }

    for (const file of filesUnder(dir).filter((candidate) => candidate.endsWith(".md"))) {
      const text = fs.readFileSync(file, "utf-8");
      const fileRel = path.relative(root, file);

      if (/spec-template\.(?:compact|standard|deep)\.md$/u.test(file)) {
        errors.push(
          ...inspectTemplateRecords(text, file.endsWith("compact.md")).map(
            (error) => `${fileRel}: ${error}`,
          ),
        );
      }

      inspectLocalReferences(text, { file, fileRel, dir }, errors);
    }
  };

  for (const host of hosts) {
    inspectHost(host);
  }

  inspectScenarioInventory(root, targetNames, errors);

  return errors;
};

export const testInterviewerContractChecks = () => {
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
};
