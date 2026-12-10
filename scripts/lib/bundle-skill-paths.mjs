import fs from "node:fs";
import path from "node:path";
import {
  readSkillName,
  readOpenAiRouting,
  validateOpenAiRouting,
} from "./bundle-routing-metadata.mjs";

const IDENTIFIER = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const isText = (value) => Object(value) !== value && String(value) === value;

export const relativePosix = function relativePosix(root, absolutePath) {
  return path.relative(root, absolutePath).split(path.sep).join("/");
};

const isSafeSourcePath = function isSafeSourcePath(source) {
  if (!isText(source) || source.includes("\\") || source.startsWith("/")) {
    return false;
  }

  const segments = source.split("/");

  return (
    segments.length === 3 &&
    segments[0] === "skills" &&
    segments.every((segment) => segment.length > 0 && segment !== "." && segment !== "..") &&
    source === path.posix.normalize(source) &&
    segments.slice(1).every((segment) => IDENTIFIER.test(segment))
  );
};

const assertNoSymlinkPath = function assertNoSymlinkPath(root, absolutePath, errors, label) {
  const relative = path.relative(root, absolutePath);
  const segments = relative.split(path.sep).filter(Boolean);
  let current = root;

  for (const segment of segments) {
    current = path.join(current, segment);
    let stat;

    try {
      stat = fs.lstatSync(current);
    } catch {
      return true;
    }

    if (stat.isSymbolicLink()) {
      errors.push(`${label} must not traverse symlink ${relativePosix(root, current)}`);

      return false;
    }
  }

  return true;
};

const hasSkillFiles = (skillPath, source, errors) => {
  let skillStat;

  try {
    skillStat = fs.lstatSync(skillPath);
  } catch {
    errors.push(`skill source does not exist: ${source}`);

    return false;
  }

  if (!skillStat.isDirectory()) {
    errors.push(`skill source must be a directory: ${source}`);

    return false;
  }

  const skillFile = path.join(skillPath, "SKILL.md");
  let skillFileStat;

  try {
    skillFileStat = fs.lstatSync(skillFile);
  } catch {
    errors.push(`skill source is missing SKILL.md: ${source}`);

    return false;
  }

  if (!skillFileStat.isFile() || skillFileStat.isSymbolicLink()) {
    errors.push(`skill source SKILL.md must be a regular file: ${source}`);

    return false;
  }

  return true;
};

const checkSkillName = (skillPath, { source, name }, errors) => {
  try {
    const skillName = readSkillName(skillPath);

    if (skillName !== name) {
      errors.push(`skills[].name ${name} does not match SKILL.md frontmatter ${skillName}`);
    }

    if (skillName !== path.posix.basename(source)) {
      errors.push(`SKILL.md frontmatter name ${skillName} does not match source folder ${source}`);
    }
  } catch (error) {
    errors.push(`${source}/SKILL.md: ${error.message}`);
  }
};

const isExcludedSource = (source) =>
  ["skills/cursor-operations/", "skills/claude-operations/"].some((prefix) =>
    source.startsWith(prefix),
  ) || source.includes("/incubator/");

export const validateSkillSource = function validateSkillSource(
  root,
  entry,
  errors,
  allowedProducts,
) {
  const { source } = entry;

  if (!isSafeSourcePath(source)) {
    errors.push(
      `skills[].source must be a normalized POSIX path with exactly three safe segments: ${source}`,
    );

    return;
  }

  if (isExcludedSource(source)) {
    errors.push(
      `Codex bundle source may not select Cursor, Claude, or incubator content: ${source}`,
    );
  }

  const skillPath = path.join(root, source);

  if (!assertNoSymlinkPath(root, skillPath, errors, "skill source")) {
    return;
  }

  if (!hasSkillFiles(skillPath, source, errors)) {
    return;
  }

  checkSkillName(skillPath, entry, errors);

  const metadataPath = path.join(skillPath, "agents", "openai.yaml");

  if (!assertNoSymlinkPath(root, metadataPath, errors, "skill metadata")) {
    return;
  }

  try {
    const { metadataPath: routingPath, metadata } = readOpenAiRouting(skillPath);
    validateOpenAiRouting(metadata, errors, relativePosix(root, routingPath), allowedProducts);
  } catch (error) {
    errors.push(
      `${relativePosix(root, path.join(skillPath, "agents/openai.yaml"))}: ${error.message}`,
    );
  }
};
