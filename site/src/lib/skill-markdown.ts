import path from "node:path";

import { REPO_BLOB_URL, repoUrl } from "./repository-links";

export const firstMarkdownHeading = function firstMarkdownHeading(
  markdown: string,
): string | undefined {
  const match = /^#\s+(?<heading>.+)$/mu.exec(markdown);

  return match?.groups?.heading?.trim();
};

const stripFirstHeading = function stripFirstHeading(markdown: string) {
  return markdown.trimStart().replace(/^#\s+.+(?:\n+|$)/u, "");
};

const resolveLinkTarget = function resolveLinkTarget(sourceDir: string, target: string) {
  const match = /^(?<path>[^?#]*)(?<suffix>[?#].*)?$/u.exec(target);
  const pathPart = match?.groups?.path ?? target;
  const targetSuffix = match?.groups?.suffix ?? "";

  const resolved = path.posix
    .normalize(path.posix.join(sourceDir, pathPart))
    .split(path.sep)
    .join("/");

  return { resolved, targetSuffix };
};

export const normalizeSkillMarkdown = function normalizeSkillMarkdown(
  markdown: string,
  sourceDir = "",
): string {
  let activeFence: { marker: string; length: number } | undefined;

  return stripFirstHeading(markdown)
    .split("\n")
    .map((line) => {
      const fenceMatch = /^\s*(?<fence>`{3,}|~{3,})/u.exec(line);

      if (fenceMatch) {
        const [, fence] = fenceMatch;

        if (!activeFence) {
          activeFence = { marker: fence[0], length: fence.length };
        } else if (fence.startsWith(activeFence.marker) && fence.length >= activeFence.length) {
          activeFence = undefined;
        }

        return line;
      }

      if (activeFence) {
        return line;
      }

      const withNormalizedHeading = line.replace(/^#\s+/u, "## ");

      if (!sourceDir) {
        return withNormalizedHeading;
      }

      return withNormalizedHeading.replaceAll(
        /(?<prefix>!?\[[^\]\n]*\]\()(?<target>[^)\s]+)(?<suffix>[^)\n]*\))/gu,
        (match, prefix: string, target: string, suffix: string) => {
          if (/^(?:[A-Za-z][A-Za-z0-9+.-]*:|#|\/)/u.test(target)) {
            return match;
          }

          const { resolved, targetSuffix } = resolveLinkTarget(sourceDir, target);

          if (resolved === ".." || resolved.startsWith("../")) {
            return match;
          }

          return `${prefix}${repoUrl(resolved)}${targetSuffix}${suffix}`;
        },
      );
    })
    .join("\n");
};

const assertMarkdownNormalizationBehavior = function assertMarkdownNormalizationBehavior(): void {
  const fixture = [
    "# Page title",
    "",
    "# Section",
    "",
    "[Reference](references/example.md)",
    "",
    "```md",
    "# Example heading",
    "[Literal](references/example.md)",
    "```",
  ].join("\n");

  const normalized = normalizeSkillMarkdown(fixture, "skills/example");

  if (
    !normalized.includes("## Section") ||
    !normalized.includes(`${REPO_BLOB_URL}/skills/example/references/example.md`) ||
    !normalized.includes("```md\n# Example heading\n[Literal](references/example.md)\n```")
  ) {
    throw new Error("Skill Markdown heading normalization changed fenced example content.");
  }
};

export const summarizeDescription = function summarizeDescription(
  value: string,
  maxLength = 116,
): string {
  const normalized = value.replaceAll(/\s+/gu, " ").trim();
  const sentenceMatch = /[.!?](?=\s|$)/u.exec(normalized);

  const firstSentence =
    sentenceMatch?.index === undefined ? normalized : normalized.slice(0, sentenceMatch.index + 1);

  if (firstSentence.length <= maxLength) {
    return firstSentence;
  }

  const clauseEnds = Array.from(
    firstSentence.slice(0, maxLength).matchAll(/[,;]/gu),
    (match) => match.index,
  );

  const clauseEnd = clauseEnds.findLast((index) => index >= Math.floor(maxLength * 0.45));

  if (clauseEnd !== undefined) {
    return `${firstSentence.slice(0, clauseEnd).trimEnd()}.`;
  }

  const candidate = firstSentence.slice(0, maxLength - 1);
  const wordBoundary = candidate.lastIndexOf(" ");

  const summary =
    wordBoundary >= Math.floor(maxLength * 0.65) ? candidate.slice(0, wordBoundary) : candidate;

  return `${summary.trimEnd()}…`;
};

const assertSummaryBehavior = function assertSummaryBehavior(): void {
  const multiSentence = summarizeDescription(
    "First sentence. A second sentence must not appear in the compact catalog card.",
  );

  const longSentence = summarizeDescription("A ".repeat(90).trim());

  const longClause = summarizeDescription(
    "Build reliable skills from explicit evidence, long templates, and additional implementation details that do not belong in a compact card.",
  );

  if (
    multiSentence !== "First sentence." ||
    longSentence.length > 116 ||
    longClause !== "Build reliable skills from explicit evidence, long templates."
  ) {
    throw new Error("Compact skill summaries must remain one short sentence.");
  }
};

assertMarkdownNormalizationBehavior();

assertSummaryBehavior();
