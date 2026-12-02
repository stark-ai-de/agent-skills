import type { Nodes, Parent, Root, Text } from "mdast";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import { unified } from "unified";
import {
  MAX_MARKDOWN_BYTES,
  areValidOptions,
  type BionicOptions,
  type RenderContext,
  type TransformResult,
} from "./options.js";
import { wordEdits } from "./words.js";

const parser = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkMath, { singleDollarTextMath: true })
  .use(remarkFrontmatter, ["yaml", "toml"]);

const protectedTypes = new Set([
  "blockquote",
  "code",
  "inlineCode",
  "strong",
  "emphasis",
  "delete",
  "link",
  "linkReference",
  "image",
  "imageReference",
  "definition",
  "math",
  "inlineMath",
  "html",
  "yaml",
  "toml",
]);
const formattedTypes = new Set([
  "strong",
  "emphasis",
  "delete",
  "link",
  "linkReference",
  "inlineCode",
]);
const blockTypes = new Set(["paragraph", "heading", "listItem", "tableCell"]);

interface SourceEdit {
  start: number;
  end: number;
  replacement: string;
}
interface GeneratedSpan {
  start: number;
  end: number;
}

function children(node: Nodes): Nodes[] {
  return "children" in node ? (node.children as Nodes[]) : [];
}

function containsHtml(node: Nodes): boolean {
  return node.type === "html" || children(node).some(containsHtml);
}

function containsAmbiguousText(node: Nodes, markdown: string): boolean {
  if (
    node.type === "text" &&
    node.position?.start.offset !== undefined &&
    node.position.end.offset !== undefined
  ) {
    const raw = markdown.slice(node.position.start.offset, node.position.end.offset);
    return raw === node.value && (/[\[\]]/u.test(raw) || /(?:^|\s)[*_~]{1,2}(?:\s|$)/u.test(raw));
  }
  return children(node).some((child) => containsAmbiguousText(child, markdown));
}

function walk(
  node: Nodes,
  ancestors: Nodes[],
  markdown: string,
  options: Readonly<BionicOptions>,
  edits: SourceEdit[],
): void {
  if (
    node.type === "text" &&
    node.position?.start.offset !== undefined &&
    node.position.end.offset !== undefined
  ) {
    if (ancestors.some((item) => protectedTypes.has(item.type))) return;
    const block = [...ancestors].reverse().find((item) => blockTypes.has(item.type));
    if (block && containsHtml(block)) return;
    const start = node.position.start.offset;
    const end = node.position.end.offset;
    if (markdown.slice(start, end) !== node.value) return;
    const parent = ancestors.at(-1);
    const siblings = parent ? children(parent) : [];
    const index = siblings.indexOf(node);
    const before = index > 0 ? siblings[index - 1] : undefined;
    const after = index >= 0 ? siblings[index + 1] : undefined;
    const local = wordEdits(
      node.value,
      options,
      Boolean(before && formattedTypes.has(before.type)),
      Boolean(after && formattedTypes.has(after.type)),
    );
    for (const edit of local)
      edits.push({
        start: start + edit.start,
        end: start + edit.end,
        replacement: `**${edit.prefix}**`,
      });
    return;
  }
  for (const child of children(node)) walk(child, [...ancestors, node], markdown, options, edits);
}

function applyEdits(
  markdown: string,
  edits: SourceEdit[],
): { candidate: string; spans: GeneratedSpan[] } {
  const ordered = [...edits].sort((a, b) => a.start - b.start);
  const chunks: string[] = [];
  const spans: GeneratedSpan[] = [];
  let sourceOffset = 0;
  let candidateOffset = 0;
  for (const edit of ordered) {
    const unchanged = markdown.slice(sourceOffset, edit.start);
    chunks.push(unchanged, edit.replacement);
    candidateOffset += unchanged.length;
    spans.push({ start: candidateOffset, end: candidateOffset + edit.replacement.length });
    candidateOffset += edit.replacement.length;
    sourceOffset = edit.end;
  }
  chunks.push(markdown.slice(sourceOffset));
  return { candidate: chunks.join(""), spans };
}

type Comparable = { type: string; value?: string; children?: Comparable[]; [key: string]: unknown };

function normalize(node: Nodes, generated: Set<string>): Comparable | Comparable[] {
  const copy: Comparable = { type: node.type };
  for (const [key, value] of Object.entries(node)) {
    if (key === "position" || key === "children" || key === "type") continue;
    copy[key] = value;
  }
  if ("children" in node) {
    const normalized: Comparable[] = [];
    for (const child of node.children as Nodes[]) {
      const position = child.position;
      const key =
        position?.start.offset !== undefined && position.end.offset !== undefined
          ? `${position.start.offset}:${position.end.offset}`
          : "";
      const item =
        child.type === "strong" && generated.has(key)
          ? (child as Parent).children.flatMap((inner) => normalize(inner as Nodes, generated))
          : normalize(child, generated);
      for (const next of Array.isArray(item) ? item : [item]) {
        const previous = normalized.at(-1);
        if (previous?.type === "text" && next.type === "text")
          previous.value = `${previous.value ?? ""}${next.value ?? ""}`;
        else normalized.push(next);
      }
    }
    copy.children = normalized;
  }
  return copy;
}

function isStructurallySafe(original: Root, candidate: Root, spans: GeneratedSpan[]): boolean {
  const generated = new Set(spans.map((span) => `${span.start}:${span.end}`));
  const found = new Set<string>();
  const collect = (node: Nodes): void => {
    if (
      node.type === "strong" &&
      node.position?.start.offset !== undefined &&
      node.position.end.offset !== undefined
    ) {
      const key = `${node.position.start.offset}:${node.position.end.offset}`;
      if (generated.has(key)) found.add(key);
    }
    for (const child of children(node)) collect(child);
  };
  collect(candidate);
  if (found.size !== generated.size) return false;
  return (
    JSON.stringify(normalize(original, new Set())) ===
    JSON.stringify(normalize(candidate, generated))
  );
}

function unchanged(
  markdown: string,
  skippedReason: NonNullable<TransformResult["skippedReason"]>,
): TransformResult {
  return { markdown, changed: false, skippedReason };
}

export function transformMarkdown(
  markdown: string,
  options: Readonly<BionicOptions>,
  context: Readonly<RenderContext>,
): TransformResult {
  if (!areValidOptions(options)) return unchanged(markdown, "invalid-options");
  if (!options.enabled) return unchanged(markdown, "disabled");
  if (context.isStreaming) return unchanged(markdown, "streaming");
  if (Buffer.byteLength(markdown, "utf8") > MAX_MARKDOWN_BYTES)
    return unchanged(markdown, "size-limit");
  if (/\\\(|\\\)|\\\[|\\\]/u.test(markdown)) return unchanged(markdown, "unsafe-markdown");
  try {
    const original = parser.parse(markdown);
    if (containsAmbiguousText(original, markdown)) return unchanged(markdown, "unsafe-markdown");
    const edits: SourceEdit[] = [];
    walk(original, [], markdown, options, edits);
    if (edits.length === 0) return { markdown, changed: false };
    const { candidate, spans } = applyEdits(markdown, edits);
    const reparsed = parser.parse(candidate);
    if (!isStructurallySafe(original, reparsed, spans))
      return unchanged(markdown, "unsafe-markdown");
    return { markdown: candidate, changed: true };
  } catch {
    return unchanged(markdown, "unsafe-markdown");
  }
}
