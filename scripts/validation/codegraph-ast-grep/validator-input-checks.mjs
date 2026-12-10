import fs from "node:fs";
import path from "node:path";

import { asciiLower } from "./command-safety-pipelines.mjs";
import { walk } from "./evidence-hashes.mjs";

const requiredHeadings = new Map([
  ["Should Trigger", /^## Should Trigger$/mu],
  ["Prompt", /^## Prompt$/mu],
  ["Expected Behavior", /^## Expected Behavior$/mu],
]);

const markdownSection = (text, heading) => {
  const escaped = heading.replaceAll(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  const headingMatch = new RegExp(`^## ${escaped}[ \\t]*$`, "mu").exec(text);

  if (!headingMatch) {
    return "";
  }

  const remainder = text.slice(headingMatch.index + headingMatch[0].length).replace(/^\r?\n/u, "");
  const nextHeading = remainder.search(/^## /mu);

  return (nextHeading === -1 ? remainder : remainder.slice(0, nextHeading)).trim();
};

export const evalCaseErrors = (relativePath, text) => {
  const errors = [];

  for (const [heading, pattern] of requiredHeadings) {
    if (!pattern.test(text)) {
      errors.push(`${relativePath}: missing ${heading} section`);
    }
  }

  const shouldTrigger = markdownSection(text, "Should Trigger");
  const prompt = markdownSection(text, "Prompt");
  const expectedBehavior = markdownSection(text, "Expected Behavior");

  if (!/^(?:yes|no|boundary case)\.?$/u.test(asciiLower(shouldTrigger))) {
    errors.push(`${relativePath}: Should Trigger must contain exactly Yes, No, or Boundary case`);
  }

  if (prompt.length < 20) {
    errors.push(`${relativePath}: Prompt must contain a non-trivial user request`);
  }

  if (expectedBehavior.length < 40 || !/^[-*] /mu.test(expectedBehavior)) {
    errors.push(`${relativePath}: Expected Behavior must contain actionable bullet assertions`);
  }

  return errors;
};

export const runtimeAllowlistErrors = (root, skillDir, files) => {
  const allowed = new Set(files.map((file) => path.normalize(file)));

  const unexpected = walk(skillDir).filter(
    (file) =>
      !fs.lstatSync(file).isFile() || !allowed.has(path.normalize(path.relative(root, file))),
  );

  if (unexpected.length === 0) {
    return [];
  }

  return [
    `runtime payload: files outside the explicit runtime allowlist: ${unexpected
      .map((file) => path.relative(root, file))
      .join(", ")}`,
  ];
};
