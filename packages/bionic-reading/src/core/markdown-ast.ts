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
  "blockquote", "code", "inlineCode", "strong", "emphasis", "delete", "link", "linkReference",
  "image", "imageReference", "definition", "math", "inlineMath", "html", "yaml", "toml",
]);
const formattedTypes = new Set(["strong", "emphasis", "delete", "link", "linkReference", "inlineCode"]);
const blockTypes = new Set(["paragraph", "heading", "listItem", "tableCell"]);

export const parser = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkMath, { singleDollarTextMath: true })
  .use(remarkFrontmatter, ["yaml", "toml"]);

export const childNodes = (node: Nodes): Nodes[] =>
  "children" in node ? node.children : [];

const containsHtml = (node: Nodes): boolean =>
  node.type === "html" || childNodes(node).some(containsHtml);

export const containsAmbiguousText = (node: Nodes, markdown: string): boolean => {
  const { position } = node;

  if (node.type !== "text" || position?.start.offset === undefined || position.end.offset === undefined) {
    return childNodes(node).some((child) => containsAmbiguousText(child, markdown));
  }

  const raw = markdown.slice(position.start.offset, position.end.offset);

  return raw === node.value && (/[[\]]/u.test(raw) || /(?:^|\s)[*_~]{1,2}(?:\s|$)/u.test(raw));
};

const textEdits = (node: Nodes, ancestors: Nodes[], state: WalkState): SourceEdit[] => {
  if (node.type !== "text" || node.position?.start.offset === undefined || node.position.end.offset === undefined) {
    return [];
  }

  const block = ancestors.toReversed().find((item) => blockTypes.has(item.type));
  const isProtected = ancestors.some((item) => protectedTypes.has(item.type));
  const start = node.position.start.offset;
  const end = node.position.end.offset;

  if (isProtected || (block !== undefined && containsHtml(block)) || state.markdown.slice(start, end) !== node.value) {
    return [];
  }

  const parent = ancestors.at(-1);
  const siblings = parent === undefined ? [] : childNodes(parent);
  const index = siblings.indexOf(node);
  const before = index > 0 ? siblings[index - 1] : undefined;
  const after = index === -1 ? undefined : siblings[index + 1];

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
