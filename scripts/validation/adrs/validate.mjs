import { validateSupersession } from "./supersession.mjs";
import { validateAdrReferences } from "./references.mjs";
import { readAdrHeading, readAdrMetadata, variants, variantLabels } from "./header.mjs";
import { validateAdrBody } from "./body.mjs";
import { adrMetadataPolicy, validateMetadata } from "./metadata.mjs";
import { validateCatalog } from "./catalog.mjs";
import { readDecisionLock, validateDecisionLock } from "./decision-lock.mjs";
import fs from "node:fs";
import path from "node:path";
import { validateMarkdownLinks } from "./markdown-links.mjs";

const root = process.cwd();
const adrDir = path.join(root, "docs", "adrs");
const catalogPath = path.join(root, "docs", "adrs.md");
const decisionLockPath = path.join(root, "scripts", "validation", "adrs", "decision-lock.tsv");
const errors = [];
const { allowedCategories, allowedStatuses, categories, metadataFields } = adrMetadataPolicy;

const requiredTemplates = variants.map((variant) => `TEMPLATE.${variant}.md`);
const sharedMetadataFields = metadataFields.filter((field) => field !== "Variant");

const filenamePattern =
  /^(?<id>\d{4})-(?<slug>[a-z0-9]+(?:-[a-z0-9]+)*)\.(?<variant>short|long|guide)\.md$/u;

const legacyFilenamePattern = /^\d{4}-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/u;

const addError = function addError(message) {
  errors.push(message);
};

const expectedNavigation = function expectedNavigation(stem, variant) {
  const short = variant === "short" ? "**Short**" : `[Short](${stem}.short.md)`;
  const long = variant === "long" ? "**Long, canonical**" : `[Long, canonical](${stem}.long.md)`;
  const guide = variant === "guide" ? "**Guide**" : `[Guide](${stem}.guide.md)`;

  return `Variants: ${short} · ${long} · ${guide}`;
};

const validateNavigation = function validateNavigation(lines, stem, variant, reportError) {
  const navigationIndex = metadataFields.length + 3;

  if (lines[metadataFields.length + 2] !== "") {
    reportError(`expected one blank line after metadata`);
  }

  const expectedNav = expectedNavigation(stem, variant);

  if (lines[navigationIndex] !== expectedNav) {
    reportError(`navigation must be exactly "${expectedNav}"`);
  }

  if (lines[navigationIndex + 1] !== "") {
    reportError(`expected one blank line after navigation`);
  }
};

const validateIdentity = function validateIdentity(id, heading, metadata, reportError) {
  if (metadata.ID !== `ADR-${id}`) {
    reportError(`ID must match the filename`);
  }

  if (heading?.id !== id) {
    reportError(`H1 ID must match the filename`);
  }

  if (heading?.title !== metadata.Title) {
    reportError(`H1 title must match Title metadata`);
  }
};

const parseAdrFile = function parseAdrFile(file, match) {
  const full = path.join(adrDir, file);
  const rel = path.relative(root, full);
  const text = fs.readFileSync(full, "utf-8");
  const { id, slug, variant } = match.groups;
  const stem = `${id}-${slug}`;

  const reportError = (message) => addError(`${rel}: ${message}`);
  const lines = text.split("\n");
  const heading = readAdrHeading(text, lines, reportError);
  const metadata = readAdrMetadata(lines, metadataFields, reportError);

  validateNavigation(lines, stem, variant, reportError);

  validateIdentity(id, heading, metadata, reportError);

  validateMetadata(
    metadata,
    variantLabels[variant],
    { allowedStatuses, allowedCategories },
    reportError,
  );

  const { supersedes, supersededBy } = validateAdrReferences(metadata, id, reportError);
  const decision = validateAdrBody(text, variantLabels[variant], reportError);

  return {
    file,
    rel,
    full,
    id,
    slug,
    stem,
    variant,
    text,
    metadata,
    supersedes,
    supersededBy,
    decision,
  };
};

const validateTemplateContent = function validateTemplateContent(file, text) {
  if (/[ \t]+$/mu.test(text)) {
    addError(`docs/adrs/${file}: trailing whitespace is not allowed`);
  }

  for (const field of metadataFields) {
    if (!new RegExp(`^${field}: .+$`, "mu").test(text)) {
      addError(`docs/adrs/${file}: missing ${field}`);
    }
  }

  const variant = file.match(/^TEMPLATE\.(?<variant>short|long|guide)\.md$/u)?.groups.variant;

  if (variant && !text.includes(expectedNavigation("0000-short-title", variant))) {
    addError(`docs/adrs/${file}: invalid template navigation`);
  }
};

const validateTemplates = function validateTemplates() {
  for (const file of requiredTemplates) {
    const full = path.join(adrDir, file);

    if (!fs.existsSync(full)) {
      addError(`docs/adrs/${file} is missing`);
      continue;
    }

    const text = fs.readFileSync(full, "utf-8");

    validateTemplateContent(file, text);
  }

  if (fs.existsSync(path.join(adrDir, "TEMPLATE.md"))) {
    addError("docs/adrs/TEMPLATE.md is forbidden after the triplet cutover");
  }
};

if (fs.existsSync(adrDir)) {
  for (const required of ["README.md", ...requiredTemplates]) {
    if (!fs.existsSync(path.join(adrDir, required))) {
      addError(`docs/adrs/${required} is missing`);
    }
  }

  validateTemplates();

  const allMarkdown = fs
    .readdirSync(adrDir)
    .filter((file) => file.endsWith(".md"))
    .toSorted();

  const records = new Map();

  for (const file of allMarkdown) {
    if (file === "README.md" || requiredTemplates.includes(file)) {
      continue;
    }

    if (legacyFilenamePattern.test(file)) {
      addError(`docs/adrs/${file}: legacy unsuffixed numbered ADR is forbidden`);
      continue;
    }

    const match = file.match(filenamePattern);

    if (!match) {
      addError(`docs/adrs/${file}: unexpected Markdown file`);
      continue;
    }

    const parsed = parseAdrFile(file, match);
    const { id, stem, variant } = parsed;

    if (!records.has(id)) {
      records.set(id, { id, stem, variants: new Map() });
    }

    const record = records.get(id);

    if (record.stem !== stem) {
      addError(`docs/adrs: ADR-${id} uses multiple filename stems`);
    }

    if (record.variants.has(variant)) {
      addError(`docs/adrs: ADR-${id} has duplicate ${variant} variants`);
    }

    record.variants.set(variant, parsed);
  }

  const ids = [...records.keys()].toSorted();
  const highestId = Number(ids.at(-1) ?? 0);

  const expectedIds = Array.from({ length: highestId }, (_, index) =>
    String(index + 1).padStart(4, "0"),
  );

  if (ids.join("\n") !== expectedIds.join("\n")) {
    const missing = expectedIds.filter((id) => !records.has(id));
    const unexpected = ids.filter((id) => !expectedIds.includes(id));

    if (missing.length) {
      addError(`docs/adrs: missing expected ADR IDs ${missing.join(", ")}`);
    }

    if (unexpected.length) {
      addError(`docs/adrs: unexpected ADR IDs ${unexpected.join(", ")}`);
    }
  }

  const decisionLocks = readDecisionLock(
    decisionLockPath,
    path.relative(root, decisionLockPath),
    addError,
  );

  for (const record of records.values()) {
    for (const variant of variants.filter((name) => !record.variants.has(name))) {
      addError(`docs/adrs: ADR-${record.id} is missing ${variant}`);
    }

    if (record.variants.size !== variants.length) {
      addError(`docs/adrs: ADR-${record.id} must contain exactly three variants`);
    }

    if (record.variants.size !== variants.length) {
      continue;
    }

    const short = record.variants.get("short");
    const long = record.variants.get("long");
    const guide = record.variants.get("guide");

    const inconsistentFields = sharedMetadataFields.filter(
      (field) =>
        new Set([short.metadata[field], long.metadata[field], guide.metadata[field]]).size !== 1,
    );

    for (const field of inconsistentFields) {
      addError(`docs/adrs: ADR-${record.id} ${field} differs across variants`);
    }

    if (short.decision !== long.decision) {
      addError(`docs/adrs: ADR-${record.id} Decision differs between Short and Long`);
    }

    validateDecisionLock(record, long, decisionLocks, addError);
  }

  for (const id of decisionLocks.keys()) {
    if (!records.has(id.slice(4))) {
      addError(`${path.relative(root, decisionLockPath)}: orphan decision lock ${id}`);
    }
  }

  validateSupersession(records, addError);

  validateCatalog(records, { catalogPath, categories, addError });
  validateMarkdownLinks(records, { root, adrDir, variants, addError });
} else {
  addError("docs/adrs directory is missing");
}

for (const file of ["AGENTS.md", "docs/adrs.md", "docs/adrs/README.md"]) {
  const full = path.join(root, file);

  if (!fs.existsSync(full)) {
    continue;
  }

  const text = fs.readFileSync(full, "utf-8");

  if (/\b(?:120\s+to\s+180|250)\s+words?\b/iu.test(text)) {
    addError(`${file}: numeric ADR word limits are forbidden`);
  }
}

if (errors.length) {
  console.error("Errors:");

  for (const error of new Set(errors)) {
    console.error(`- ${error}`);
  }

  process.exit(1);
}

console.log("ADR triplets validated.");
