import fs from "node:fs";
import path from "node:path";

export const publicFields = [
  "Workflow",
  "Source route",
  "Selection",
  "Write scope and protected originals",
  "Provider state",
  "Approval state",
  "Motion readiness",
  "Animation delivery",
];

const caseTextRequirements = new Map([
  [
    "browser-preview-fallback.md",
    [
      "managed Chrome or Chromium executable",
      "agent-browser skills get core",
      "separate explicit approval",
      "manual committed-GitHub preview",
    ],
  ],
  [
    "export-install-approval.md",
    [
      "exact install command",
      "persistence scope",
      "disk impact",
      "verification commands",
      "Local-tool approval: pending",
      "install nothing while pending",
    ],
  ],
]);

const sectionMatches = function sectionMatches(markdown, heading) {
  const headings = [...markdown.matchAll(/^## (?<heading>[^\r\n]+?)\s*$/gmu)];

  return headings.flatMap((match, index) => {
    if (match.groups.heading !== heading) {
      return [];
    }

    const bodyStart = match.index + match[0].length;
    const bodyEnd = headings[index + 1]?.index ?? markdown.length;

    return [[match[0], markdown.slice(bodyStart, bodyEnd), match.index]];
  });
};

const visualAssertionPrefixes = function visualAssertionPrefixes(markdown) {
  const sections = sectionMatches(markdown, "Visual Assertions");

  return sections.flatMap((section) =>
    [...section[1].matchAll(/^\s*[-*]\s+(?<prefix>[a-z0-9_-]+)\s*:/gimu)].map(
      (match) => match.groups.prefix,
    ),
  );
};

const checkTitle = (markdown, relative, errors) => {
  const titles = [...markdown.matchAll(/^# (?!#)\S.+$/gmu)];

  if (titles.length !== 1) {
    errors.push(`${relative}: expected exactly one non-empty level-one title`);
  }

  if (/^## Runtime Context\s*$/imu.test(markdown)) {
    errors.push(`${relative}: Runtime Context is forbidden; keep the prompt self-contained`);
  }
};

const readSections = (markdown, relative, errors) => {
  const sections = new Map();
  const sectionIndexes = [];

  for (const heading of ["Should Trigger", "Prompt", "Expected Behavior"]) {
    const matches = sectionMatches(markdown, heading);

    if (matches.length !== 1) {
      errors.push(`${relative}: expected exactly one ## ${heading} section`);
      continue;
    }

    const value = matches[0][1].trim();

    if (!value) {
      errors.push(`${relative}: ## ${heading} must not be empty`);
    }

    sections.set(heading, value);
    sectionIndexes.push(matches[0][2]);
  }

  if (
    sectionIndexes.length === 3 &&
    !(sectionIndexes[0] < sectionIndexes[1] && sectionIndexes[1] < sectionIndexes[2])
  ) {
    errors.push(`${relative}: sections must be ordered Should Trigger, Prompt, Expected Behavior`);
  }

  return sections;
};

const checkTrigger = (sections, relative, errors) => {
  const trigger = sections.get("Should Trigger");

  if (trigger && !["Yes.", "No."].includes(trigger)) {
    errors.push(`${relative}: ## Should Trigger must be exactly Yes. or No.`);
  }

  if (trigger === "Yes.") {
    const expected = sections.get("Expected Behavior") || "";

    for (const field of publicFields) {
      if (!expected.includes(field)) {
        errors.push(`${relative}: positive case must assert the ${field} public field`);
      }
    }
  }
};

const checkCaseRequirements = (markdown, caseFile, relative, errors) => {
  for (const requiredText of caseTextRequirements.get(path.basename(caseFile)) || []) {
    if (!markdown.includes(requiredText)) {
      errors.push(`${relative}: expected case-specific contract text: ${requiredText}`);
    }
  }

  for (const prefix of visualAssertionPrefixes(markdown)) {
    if (/(?:gif|apng|webp)/iu.test(prefix)) {
      errors.push(`${relative}: v0.5 must not add GIF/APNG/WebP visual assertion prefix ${prefix}`);
    }
  }
};

export const validateCaseSchema = (root, caseFile, markdownFixture = null) => {
  const relative = path.relative(root, caseFile);
  let markdown = markdownFixture;

  if (markdownFixture === null) {
    try {
      markdown = fs.readFileSync(caseFile, "utf-8");
    } catch (error) {
      return [`${relative}: unable to read eval case (${error.message})`];
    }
  }

  const errors = [];
  checkTitle(markdown, relative, errors);

  const sections = readSections(markdown, relative, errors);
  checkTrigger(sections, relative, errors);
  checkCaseRequirements(markdown, caseFile, relative, errors);

  return errors;
};
