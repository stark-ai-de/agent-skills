import fs from "node:fs";
import path from "node:path";

import { headingCount } from "./markdown-headings.mjs";
import { sectionText } from "../lib/markdown-contract.mjs";

const readMetadata = function readMetadata(field, { lines, rel, fail }) {
  const prefix = `${field}: `;
  const values = lines.filter((line) => line.startsWith(prefix));

  if (values.length !== 1) {
    fail(`${rel}: lineage target must contain exactly one ${field} field`);

    return null;
  }

  return values[0].slice(prefix.length);
};

const validateSourceMetadata = function validateSourceMetadata(sourceId, lines, rel, fail) {
  const metadata = (field) => readMetadata(field, { lines, rel, fail });

  if (!(lines[0] ?? "").startsWith(`# ${sourceId}: `)) {
    fail(`${rel}: lineage target H1 must identify ${sourceId}`);
  }

  if (metadata("ID") !== sourceId) {
    fail(`${rel}: lineage target ID must be ${sourceId}`);
  }

  const status = metadata("Status");

  if (!new Set(["Accepted", "Superseded"]).has(status)) {
    fail(`${rel}: lineage target Status must be Accepted or Superseded`);
  }

  if (metadata("Variant") !== "Long") {
    fail(`${rel}: lineage target Variant must be Long`);
  }

  if (metadata("Canonical variant") !== "Long") {
    fail(`${rel}: lineage target Canonical variant must be Long`);
  }
};

const resolveSource = function resolveSource(sourceId, context) {
  const { cache, repositoryAdrsDir, decisionLineageFile, relative, readRegularFile, fail } =
    context;

  if (!/^ADR-\d{4}$/u.test(sourceId ?? "")) {
    return null;
  }

  if (cache.has(sourceId)) {
    return cache.get(sourceId);
  }

  const label = sourceId.slice("ADR-".length);

  const matches = fs.existsSync(repositoryAdrsDir)
    ? fs
        .readdirSync(repositoryAdrsDir)
        .filter((name) => name.startsWith(`${label}-`) && name.endsWith(".long.md"))
    : [];

  if (matches.length !== 1) {
    fail(
      `${relative(decisionLineageFile)}: ${sourceId} must resolve to exactly one repository Long ADR; found ${matches.length}`,
    );

    return null;
  }

  const file = path.join(repositoryAdrsDir, matches[0]);
  const text = readRegularFile(file);
  const rel = relative(file);
  const lines = text.split(/\r?\n/u);

  validateSourceMetadata(sourceId, lines, rel, fail);

  const source = {
    id: sourceId,
    url: `https://github.com/stark-ai-de/agent-skills/blob/main/docs/adrs/${matches[0]}`,
  };

  cache.set(sourceId, source);

  return source;
};

export const createLineageTextFormatter = function createLineageTextFormatter(options) {
  const context = { ...options, cache: new Map() };

  return (entry) =>
    entry.relations
      .map((relation) => {
        const sources = (Array.isArray(relation?.sources) ? relation.sources : [])
          .map((sourceId) => resolveSource(sourceId, context))
          .filter(Boolean)
          .map((source) => `[${source.id}](${source.url})`)
          .join(", ");

        return `- \`${relation?.type}\`: ${sources}.`;
      })
      .join("\n");
};

export const validateGuideLineage = function validateGuideLineage(guide, lineage, context) {
  const { fail, expectedLineageText, lineageFile } = context;

  if (!guide || !lineage) {
    return;
  }

  const lineageHeadingCount = headingCount(guide.text, "Decision lineage");

  if (lineage.disposition === "independent") {
    if (lineageHeadingCount !== 0 || /^Decision lineage:/imu.test(guide.text)) {
      fail(`${guide.rel}: independent disposition must omit Decision lineage`);
    }

    return;
  }

  const expected = expectedLineageText(lineage);

  if (lineageHeadingCount !== 1) {
    fail(`${guide.rel}: material disposition requires exactly one Decision lineage section`);
  } else if (sectionText(guide.text, "Decision lineage") !== expected) {
    fail(`${guide.rel}: Decision lineage does not match ${lineageFile}`);
  }
};
