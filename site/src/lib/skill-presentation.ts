import { readFile } from "node:fs/promises";
import path from "node:path";

import { marked } from "marked";
import sanitizeHtml from "sanitize-html";

import { repoUrl } from "./repository-links";
import { normalizeSkillMarkdown } from "./skill-markdown";
import { sourceDates } from "./skill-source-dates";
import type { SkillKind } from "./skill-catalog-types";

const PUBLIC_DOCUMENTATION_BY_SKILL = new Map<string, string>([
  ["jev-capability-advisor", "docs/skills/jev-capability-advisor/README.md"],
]);

const PUBLIC_PRESENTATION_SOURCES_BY_SKILL = new Map<string, readonly string[]>([
  [
    "jev-capability-advisor",
    [
      "docs/skills/jev-capability-advisor/benchmarks/README.md",
      "skill-evals/jev-capability-advisor/benchmarks/next-skill-2026-09-24.json",
      "skill-evals/jev-capability-advisor/benchmarks/native-next-skill-2026-09-24.json",
      "skill-evals/jev-capability-advisor/benchmarks/next-skill-2026-09-25.json",
      "skill-evals/jev-capability-advisor/benchmarks/native-next-skill-2026-09-25.json",
      "skill-evals/jev-capability-advisor/benchmarks/native-luna-low-dev9-2026-09-25.json",
      "skill-evals/jev-capability-advisor/benchmarks/optimization-development-2026-09-24.json",
      "site/src/components/jev-benchmark-promo.astro",
      "site/src/components/jev-benchmark-link.astro",
      "site/src/components/jev-feature-status.astro",
      "site/src/components/jev-luna-low-dev9.astro",
      "site/src/components/jev-next-skill-comparison.astro",
      "site/src/lib/jev-luna-low-dev9.mjs",
      "site/src/lib/jev-next-skill-benchmarks.mjs",
      "site/src/lib/jev-native-next-skill.mjs",
      "site/src/lib/jev-promo-comparison.mjs",
      "site/src/lib/jev-benchmarks.mjs",
      "site/src/lib/jev-runtime-evidence.mjs",
      "site/src/lib/jev-measurement-series.mjs",
    ],
  ],
]);

marked.use({
  gfm: true,
});

const skillHtmlSanitizerOptions: sanitizeHtml.IOptions = {
  allowedTags: [
    "a",
    "blockquote",
    "br",
    "code",
    "del",
    "em",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "hr",
    "img",
    "li",
    "ol",
    "p",
    "pre",
    "strong",
    "table",
    "tbody",
    "td",
    "th",
    "thead",
    "tr",
    "ul",
  ],
  allowedAttributes: {
    a: ["href", "title"],
    img: ["alt", "height", "src", "title", "width"],
    th: ["align"],
    td: ["align"],
  },
  allowedSchemes: ["http", "https", "mailto"],
  allowProtocolRelative: false,
};

const sanitizeSkillHtml = function sanitizeSkillHtml(html: string) {
  return sanitizeHtml(html, skillHtmlSanitizerOptions);
};

const assertSanitizerBehavior = function assertSanitizerBehavior() {
  const sanitized = sanitizeSkillHtml(
    '<script>alert(1)</script><a href="javascript:alert(1)" onclick="alert(1)">x</a><img src="https://example.com/x.png" onerror="alert(1)">',
  );

  if (/(?:<script|javascript:|onerror=|onclick=)/iu.test(sanitized)) {
    throw new Error("Skill HTML sanitizer did not remove unsafe markup.");
  }
};

assertSanitizerBehavior();

interface PresentationInput {
  repoRoot: string;
  sourcePath: string;
  name: string;
  kind: SkillKind;
  content: string;
}

interface SkillPresentation {
  documentationPath?: string;
  documentationUrl?: string;
  html: string;
  modifiedAt: string;
  publishedAt: string;
}

const latestPresentationDate = function latestPresentationDate(
  repoRoot: string,
  name: string,
  modifiedAt: string,
  documentationPath: string | undefined,
): string {
  let latest = modifiedAt;

  if (documentationPath) {
    for (const source of [
      documentationPath,
      ...(PUBLIC_PRESENTATION_SOURCES_BY_SKILL.get(name) ?? []),
    ]) {
      const date = sourceDates(repoRoot, source).modifiedAt;

      if (date > latest) {
        latest = date;
      }
    }
  }

  return latest;
};

export const readSkillPresentation = async function readSkillPresentation({
  repoRoot,
  sourcePath,
  name,
  kind,
  content,
}: PresentationInput): Promise<SkillPresentation> {
  const documentationPath = kind === "public" ? PUBLIC_DOCUMENTATION_BY_SKILL.get(name) : undefined;

  const pageMarkdown = documentationPath
    ? await readFile(path.join(repoRoot, documentationPath), "utf-8")
    : content;

  const pageSourceDir = path.dirname(documentationPath ?? sourcePath);

  const html = sanitizeSkillHtml(
    await marked.parse(normalizeSkillMarkdown(pageMarkdown, pageSourceDir)),
  );

  const { modifiedAt, publishedAt } = sourceDates(repoRoot, sourcePath);

  return {
    documentationPath,
    documentationUrl: documentationPath ? repoUrl(documentationPath) : undefined,
    html,
    modifiedAt: latestPresentationDate(repoRoot, name, modifiedAt, documentationPath),
    publishedAt,
  };
};
