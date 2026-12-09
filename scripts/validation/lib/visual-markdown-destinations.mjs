import path from "node:path";
import { readVisibleMarkdown } from "./visual-markdown-visibility.mjs";

const markdownSyntaxIsEscaped = function markdownSyntaxIsEscaped(source, index) {
  let backslashes = 0;

  for (let cursor = index - 1; cursor >= 0 && source[cursor] === "\\"; cursor -= 1) {
    backslashes += 1;
  }

  return backslashes % 2 === 1;
};

export const markdownDestinations = function markdownDestinations(file) {
  const visible = readVisibleMarkdown(file)
    .replaceAll(/<!--[\s\S]*?-->/gu, "")
    .replaceAll(/<(?<tag>pre|code|script|style)\b[^>]*>[\s\S]*?<\/\k<tag>\s*>/giu, "")
    .replaceAll(/(?<fence>`+)[\s\S]*?\k<fence>/gu, "");

  const images = new Set();
  const links = new Set();

  const inline =
    /(?<image>!?)\[[^\]\r\n]*\]\(\s*(?:<(?<bracketed>[^>\r\n]+)>|(?<bare>[^\s)\r\n]+))(?:\s+(?:"[^"\r\n]*"|'[^'\r\n]*'|\([^)\r\n]*\)))?\s*\)/gu;

  let match;

  while ((match = inline.exec(visible)) !== null) {
    if (markdownSyntaxIsEscaped(visible, match.index)) {
      continue;
    }

    const target = match.groups.bracketed || match.groups.bare;
    (match.groups.image ? images : links).add(target);
  }

  return { images, links };
};

export const localMarkdownArtifact = function localMarkdownArtifact(markdownRel, target) {
  const value = String(target).trim();

  if (!value || value.startsWith("#") || /^(?:[A-Za-z][A-Za-z0-9+.-]*:|\/\/|\/)/u.test(value)) {
    return null;
  }

  const [pathOnly] = value.split(/[?#]/u, 1);

  if (!pathOnly) {
    return null;
  }

  let decoded;

  try {
    decoded = decodeURI(pathOnly);
  } catch {
    throw new Error(`Markdown target is not a valid relative URI: ${target}`);
  }

  const relative = path.posix.normalize(path.posix.join(path.posix.dirname(markdownRel), decoded));

  if (relative === ".." || relative.startsWith("../")) {
    throw new Error(`Markdown target escapes the artifact root: ${target}`);
  }

  return relative;
};

export const evaluateMarkdownReference = function evaluateMarkdownReference({
  assertion,
  artifacts,
  matches,
}) {
  const artifactPaths = new Set(artifacts.map(({ rel }) => rel));

  for (const { file, rel } of matches) {
    const destinations = markdownDestinations(file);

    const collection =
      assertion.kind === "markdown_image" ? destinations.images : destinations.links;

    if (!collection.has(assertion.target)) {
      throw new Error(`${assertion.raw}: ${rel} lacks the requested Markdown reference`);
    }

    const referencedArtifact = localMarkdownArtifact(rel, assertion.target);

    if (referencedArtifact && !artifactPaths.has(referencedArtifact)) {
      throw new Error(`${assertion.raw}: ${rel} references missing artifact ${referencedArtifact}`);
    }
  }
};
