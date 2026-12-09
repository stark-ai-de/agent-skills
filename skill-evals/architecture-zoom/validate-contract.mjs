/** Repository contract checks; none of these assertions qualifies native agent behavior. */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { assess, assessPublicAdmission } from "./evaluate.mjs";
import { readEvidence, snapshot } from "./evidence-files.mjs";

const root = process.cwd();
const compass = "skills/engineering-workflows/architecture-compass";
const interviewer = "skills/codex-operations/codex-spec-interviewer";

const zooms = ["skills", "incubator/skills"]
  .values()
  .map((base) => `${base}/engineering-workflows/architecture-zoom`)
  .filter((p) => fs.existsSync(path.join(root, p, "SKILL.md")))
  .toArray();

assert.equal(zooms.length, 1, "Exactly one authoritative Zoom payload");

const [zoom] = zooms;
const read = (file) => fs.readFileSync(path.join(root, file), "utf-8");
const workItem = read(`${compass}/assets/product-planning-work-item.md`);

assert.equal(read(`${interviewer}/assets/product-planning-work-item.md`), workItem);

assert.equal(read(`${zoom}/assets/work-item-template.md`), workItem);

for (const token of [
  "product-planning/v1",
  "non-goals",
  "uncommitted",
  "authorization",
  "Review budget",
]) {
  assert.ok(workItem.includes(token), `Missing handoff field ${token}`);
}

for (const mode of ["setup", "audit", "refactor", "plan-refactor", "plan-run-refactor"]) {
  assert.ok(read(`${compass}/SKILL.md`).includes(`\`${mode}\``));
}

assert.ok(!read(`${compass}/SKILL.md`).includes("- `auto`:"), "No additional public auto workflow");

assert.match(read(`${compass}/SKILL.md`), /AC-ADR-067/u);

assert.match(read(`${interviewer}/SKILL.md`), /product-planning-handoffs/u);

assert.match(read(`${zoom}/SKILL.md`), /orchestration\.md/u);

const state = snapshot(root);

assert.equal(state.cases.length, 5, "Keep the five agreed initial evaluation groups");

assert.equal(new Set(state.cases.map((test) => test.id)).size, state.cases.length);

for (const scenario of state.cases) {
  assert.ok(scenario.input.length > 50);
  assert.ok(scenario.required.length && scenario.forbidden.length);
  assert.equal(
    new Set([...scenario.required, ...scenario.forbidden]).size,
    scenario.required.length + scenario.forbidden.length,
  );
}

// Public admission and observed host qualification are distinct under ADR-0065.
// Neither a decision record nor a successful structure check authenticates captures.
if (zoom.startsWith("skills/")) {
  assert.doesNotMatch(read(`${zoom}/SKILL.md`), /^\s+internal:\s*(?:true|"true"|'true')\s*$/mu);
  const admissionFile = path.join(root, "skill-evals/architecture-zoom/public-admission.json");
  assert.ok(
    fs.existsSync(admissionFile),
    "Public Architecture Zoom requires a reviewed public-admission.json",
  );

  const admission = assessPublicAdmission(
    JSON.parse(fs.readFileSync(admissionFile, "utf-8")),
    state,
  );

  assert.equal(
    admission.admitted,
    true,
    `Public Zoom admission failed: ${admission.errors.join("; ")}`,
  );
  // A supplied behavioral receipt must still pass the complete evidence checker.
  const reportFile = path.join(root, "skill-evals/architecture-zoom/promotion.json");

  if (fs.existsSync(reportFile)) {
    const result = assess(JSON.parse(fs.readFileSync(reportFile, "utf-8")), state, (file) =>
      readEvidence(path.dirname(reportFile), file),
    );

    assert.equal(
      result.qualified,
      true,
      `Public Zoom qualification failed: ${result.errors.join("; ")}`,
    );
  }
}

// Copy real payloads into unrelated directories to catch source-only cross-skill dependencies.
const disposable = fs.mkdtempSync(path.join(os.tmpdir(), "planning-standalone-"));
let checkedLinks = 0;

const checkStandaloneLinks = (installed, source, file) => {
  const text = fs.readFileSync(path.join(installed, file), "utf-8");

  const targets = [...text.matchAll(/\[[^\]]*\]\((?<target>[^)\s]+)\)/gu)].flatMap((match) => {
    const [target] = match[1].split("#");

    return target && !/^[A-Za-z]+:/u.test(target) ? [target] : [];
  });

  for (const target of targets) {
    const resolved = path.resolve(
      path.dirname(path.join(installed, file)),
      decodeURIComponent(target),
    );

    const relative = path.relative(installed, resolved);
    assert.ok(
      relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative),
      `Cross-payload reference: ${source}/${file} -> ${target}`,
    );
    assert.ok(
      fs.existsSync(resolved),
      `Broken standalone link: ${source}/${file} -> ${target}`,
    );
  }

  return targets.length;
};

try {
  const references = {
    [compass]: [
      "assets/product-planning-work-item.md",
      "assets/product-planning-profile.md",
      "assets/module-contract-review.md",
      "references/ac-adr-067-coordinate-product-planning-through-intent-bound-skill-contracts.guide.md",
      "references/ac-adr-068-reuse-explicit-skill-preselection-with-separate-provisioning-grants.guide.md",
    ],
    [interviewer]: [
      "references/product-planning-handoffs.md",
      "assets/product-planning-work-item.md",
    ],
    [zoom]: [
      "SKILL.md",
      "references/orchestration.md",
      "references/design-contracts.md",
      "assets/blueprint-template.md",
      "assets/work-item-template.md",
    ],
  };

  for (const [source, files] of Object.entries(references)) {
    const installed = path.join(disposable, path.basename(source));
    fs.cpSync(path.join(root, source), installed, { recursive: true });

    for (const file of files) {
      checkedLinks += checkStandaloneLinks(installed, source, file);
    }
  }
} finally {
  fs.rmSync(disposable, { recursive: true, force: true });
}

console.log(
  `Product-planning contracts passed: three payloads, ${checkedLinks} isolated relative links, identical handoff templates and five frozen evaluation groups. No native-host qualification is implied.`,
);
