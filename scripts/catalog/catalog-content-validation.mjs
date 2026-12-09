import fs from "node:fs";
import path from "node:path";

export const walk = function walk(dir, predicate = () => true) {
  if (!fs.existsSync(dir)) {
    return [];
  }

  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const full = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      files.push(...walk(full, predicate));
    }

    if (entry.isFile() && predicate(full)) {
      files.push(full);
    }
  }

  return files;
};

const validateReadmeRecord = function validateReadmeRecord(record, readme, rel, errors) {
  const expectedLink = `[\`${record.name}\`](${record.name}/SKILL.md)`;

  if (!readme.includes(expectedLink)) {
    errors.push(`${rel}: missing link ${expectedLink}`);
  }

  if (!readme.includes(record.description)) {
    errors.push(`${rel}: description for "${record.name}" must match SKILL.md frontmatter`);
  }
};

const validateCategory = function validateCategory(skillRoot, category, records, { root, errors }) {
  const readmePath = path.join(skillRoot.dir, category, "README.md");
  const rel = path.relative(root, readmePath);

  if (!fs.existsSync(readmePath)) {
    errors.push(`${rel}: missing category README`);

    return;
  }

  const readme = fs.readFileSync(readmePath, "utf-8");

  if (!readme.includes(skillRoot.readmeMarker)) {
    errors.push(`${rel}: ${skillRoot.readmeMarkerMessage}`);
  }

  for (const record of records.toSorted((a, b) => a.name.localeCompare(b.name))) {
    validateReadmeRecord(record, readme, rel, errors);
  }
};

export const validateCategoryReadmes = function validateCategoryReadmes(
  skillRoot,
  skillRecords,
  context,
) {
  const categories = new Map();

  for (const record of skillRecords) {
    if (!record?.name || !record.description) {
      continue;
    }

    const records = categories.get(record.category) ?? [];
    records.push(record);
    categories.set(record.category, records);
  }

  for (const [category, records] of [...categories.entries()].toSorted()) {
    validateCategory(skillRoot, category, records, context);
  }
};

const validateScript = function validateScript(file, text, rel, { skillRoot, warnings }) {
  if (file.endsWith(".sh") && !text.includes("set -euo pipefail")) {
    warnings.push(`${rel}: shell scripts should use set -euo pipefail`);
  }

  if (skillRoot.label === "public catalog" && file.endsWith(".sh")) {
    warnings.push(`${rel}: public skill helper scripts should prefer Node .mjs for portability`);
  }

  if (/\brm\s+-rf\b|\bsudo\b|\bcurl\b.*\|\s*(?:sh|bash)|\bwget\b.*\|\s*(?:sh|bash)/u.test(text)) {
    warnings.push(`${rel}: contains high-risk shell pattern; review carefully`);
  }
};

export const validateScripts = function validateScripts(files, skillRoot, { root, warnings }) {
  for (const file of files) {
    const normalized = file.replaceAll("\\", "/");
    const rel = path.relative(root, file);
    const text = fs.readFileSync(file, "utf-8");

    if (/\/scripts\//u.test(normalized)) {
      validateScript(file, text, rel, { skillRoot, warnings });
    }

    if (/(?:secret|token|password)\s*=\s*['"][^'"]+['"]/iu.test(text)) {
      warnings.push(`${rel}: possible hard-coded sensitive value pattern; review carefully`);
    }
  }
};
