import type { Nodes, Root } from "mdast";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import { unified } from "unified";
import type { BionicOptions } from "./options.js";
import { wordEdits } from "./words.js";

export interface SourceEdit {
  start: number;
  end: number;
  replacement: string;
}

interface WalkState {
  markdown: string;
  options: Readonly<BionicOptions>;
  edits: SourceEdit[];
}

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

const sourceOffsets = (node: Nodes): readonly [number, number] | undefined => {
  const start = node.position?.start.offset;
  const end = node.position?.end.offset;

  return start === undefined || end === undefined ? undefined : [start, end];
};

export const parser = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkMath, { singleDollarTextMath: true })
  .use(remarkFrontmatter, ["yaml", "toml"]);

export const childNodes = (node: Nodes): Nodes[] => ("children" in node ? node.children : []);

const containsHtml = (node: Nodes): boolean =>
  node.type === "html" || childNodes(node).some(containsHtml);

const isProtectedText = (ancestors: Nodes[]): boolean => {
  const block = ancestors.toReversed().find((item) => blockTypes.has(item.type));

  return (
    ancestors.some((item) => protectedTypes.has(item.type)) ||
    (block !== undefined && containsHtml(block))
  );
};

export const containsAmbiguousText = (node: Nodes, markdown: string): boolean => {
  const offsets = sourceOffsets(node);

  if (node.type !== "text" || offsets === undefined) {
    return childNodes(node).some((child) => containsAmbiguousText(child, markdown));
  }

  const raw = markdown.slice(...offsets);

  return raw === node.value && (/[[\]]/u.test(raw) || /(?:^|\s)[*_~]{1,2}(?:\s|$)/u.test(raw));
};

const textEdits = (node: Nodes, ancestors: Nodes[], state: WalkState): SourceEdit[] => {
  const offsets = sourceOffsets(node);

  if (node.type !== "text" || offsets === undefined) {
    return [];
  }

  const [start, end] = offsets;

  if (isProtectedText(ancestors) || state.markdown.slice(start, end) !== node.value) {
    return [];
  }

  const parent = ancestors.at(-1);
  const siblings = parent === undefined ? [] : childNodes(parent);
  const index = siblings.indexOf(node);
  const before = siblings[index - 1];
  const after = siblings[index + 1];

  return wordEdits(
    node.value,
    state.options,
    before !== undefined && formattedTypes.has(before.type),
    after !== undefined && formattedTypes.has(after.type),
  ).map((edit) => ({
    start: start + edit.start,
    end: start + edit.end,
    replacement: `**${edit.prefix}**`,
  }));
};

const walk = (node: Nodes, ancestors: Nodes[], state: WalkState): void => {
  state.edits.push(...textEdits(node, ancestors, state));

  for (const child of childNodes(node)) {
    walk(child, [...ancestors, node], state);
  }
};

export const collectSourceEdits = (
  root: Root,
  markdown: string,
  options: Readonly<BionicOptions>,
): SourceEdit[] => {
  const edits: SourceEdit[] = [];

  walk(root, [], { markdown, options, edits });

  return edits;
};
