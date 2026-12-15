import { validatePluginSkills } from "./plugin-skills.mjs";
import { walkFiles } from "../lib/source-walk.mjs";
import { validateSkillFile } from "./skill-file-validation.mjs";
import { validateCategoryReadmes, validateScripts } from "./catalog-content-validation.mjs";
import { publicPortableSkills } from "./public-portable-skills.mjs";
import { validatePortableInstallSets } from "./portable-install-validation.mjs";
import fs from "node:fs";
import path from "node:path";

import { validateInterviewerContracts } from "../../skill-evals/codex-spec-interviewer/validate-contract.mjs";

const validateSkillRoot = function validateSkillRoot(skillRoot) {
  const skillFiles = walkFiles(
    skillRoot.dir,
    (file) => path.basename(file) === "SKILL.md",
  ).toSorted();

  if (skillRoot.requireAtLeastOne && skillFiles.length === 0) {
    errors.push(`No skills found under ${path.relative(root, skillRoot.dir)}/**/SKILL.md`);
  }

  const context = {
    root,
    errors,
    warnings,
    namePattern,
    semverPattern,
    projectLocalOnlySkillNames,
    requiredSkillSections,
    foreignOpenAiPromptControls,
    knownSkillInvocationNames,
  };

  const skillRecords = skillFiles
    .map((file) => validateSkillFile(file, skillRoot, context))
    .filter(Boolean);

  validateCategoryReadmes(skillRoot, skillRecords, { root, errors });
  validateScripts(walkFiles(skillRoot.dir), skillRoot, { root, warnings });

  if (skillRoot.dir === publicSkillsDir) {
    errors.push(...validatePluginSkills(root, skillRecords));
  }

  return skillFiles.length;
};

const root = process.cwd();
const publicSkillsDir = path.join(root, "skills");
const incubatorSkillsDir = path.join(root, "incubator", "skills");
const errors = [];
const warnings = [];

const requiredSkillSections = [
  "Goal",
  "When to use",
  "When not to use",
  "Inputs to inspect",
  "Workflow",
  "Safety rules",
  "References",
  "Scripts",
  "Output format",
  "Completion criteria",
  "Failure modes",
];

const namePattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const semverPattern = /^\d+\.\d+\.\d+$/u;

const foreignOpenAiPromptControls = [
  ["Claude Code control", /\b(?:EnterPlanMode|ExitPlanMode|AskUserQuestion)\b/iu],
  ["Cursor control", /\bAskQuestion\b|\bCursor\b.*\bPlan Mode\b|\bPlan Mode\b.*\bCursor\b/iu],
];

const projectLocalOnlySkillNames = new Set([
  "agent-browser",
  "grill-me",
  "improve-codebase-architecture",
  "shadcn",
  "vercel-composition-patterns",
  "vercel-react-best-practices",
]);

const skillRoots = [
  {
    dir: publicSkillsDir,
    label: "public catalog",
    readmeMarker: ".agents/skills/",
    readmeMarkerMessage:
      "must state that third-party helper skills live outside the public catalog",
    openAiMetadataCategories: new Set(["codex-operations"]),
    requireAtLeastOne: false,
  },
  {
    dir: incubatorSkillsDir,
    label: "incubator",
    readmeMarker: "not part of the public catalog",
    readmeMarkerMessage: "must state that incubator skills are not part of the public catalog",
    requireInternalMetadata: true,
    openAiMetadataCategories: new Set(["codex-operations"]),
    requireAtLeastOne: false,
  },
];

const knownSkillInvocationNames = new Set(
  skillRoots.flatMap((skillRoot) =>
    walkFiles(skillRoot.dir, (file) => path.basename(file) === "SKILL.md").map((file) =>
      path.basename(path.dirname(file)),
    ),
  ),
);

const counts = new Map();

for (const skillRoot of skillRoots) {
  counts.set(skillRoot.label, validateSkillRoot(skillRoot));
}

const publicSkillFiles = walkFiles(publicSkillsDir, (file) => path.basename(file) === "SKILL.md");
const publicSkillNames = new Set(publicSkillFiles.map((file) => path.basename(path.dirname(file))));

const portableSkillNames = publicPortableSkills(publicSkillsDir, publicSkillFiles);
const installGuide = "plugin-sources/stark-ai-developer/docs/guide.md";

const readmePath = path.join(root, "README.md");

if (fs.existsSync(readmePath)) {
  const readme = fs.readFileSync(readmePath, "utf-8");

  if (!readme.includes("npx skills")) {
    warnings.push("README.md should include npx skills install commands");
  }

  if (!readme.includes("--skill")) {
    warnings.push("README.md should show how to install one specific skill after promotion");
  }

  if (!readme.includes("incubator/skills")) {
    warnings.push("README.md should explain the incubator skill root");
  }

  if (!readme.includes("skill-evals/")) {
    warnings.push("README.md should explain the skill-evals proof root");
  }

  if (!readme.includes(`${installGuide}#install-the-full-public-catalog-for-one-host`)) {
    errors.push("README.md must link the full public catalog install guide");
  }
} else {
  errors.push("README.md missing");
}

const guidePath = path.join(root, installGuide);

if (fs.existsSync(guidePath)) {
  validatePortableInstallSets(fs.readFileSync(guidePath, "utf-8"), installGuide, {
    errors,
    portableSkillNames,
    publicSkillNames,
  });
} else {
  errors.push(`${installGuide} missing`);
}

errors.push(...validateInterviewerContracts(root));

if (warnings.length) {
  console.log("Warnings:");

  for (const warning of warnings) {
    console.log(`- ${warning}`);
  }

  console.log("");
}

if (errors.length) {
  console.error("Errors:");

  for (const error of errors) {
    console.error(`- ${error}`);
  }

  process.exit(1);
}

console.log(
  `Validated ${counts.get("public catalog")} public skill(s) and ${counts.get("incubator")} incubator skill(s).`,
);
