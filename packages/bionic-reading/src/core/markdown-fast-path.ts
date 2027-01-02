import type { Nodes, Root, Text } from "mdast";
import type { SourceEdit } from "./markdown-ast.js";
import { childNodes } from "./markdown-ast.js";

const fastText = /[*_~\\`[\]<>$&]/u;
const fastBlockTypes = new Set(["paragraph", "heading", "listItem", "tableCell"]);

const fastInlineTypes = new Set([
  "strong",
  "emphasis",
  "delete",
  "link",
  "linkReference",
  "inlineCode",
]);

interface FastPathState {
  markdown: string;
  ordered: SourceEdit[];
  checked: Set<Nodes>;
  editIndex: number;
  safe: boolean;
}

const sourceRange = (node: Nodes): readonly [number, number] | undefined => {
  const start = node.position?.start.offset;
  const end = node.position?.end.offset;

  return start === undefined || end === undefined ? undefined : [start, end];
};

const plainText = (node: Text, markdown: string): boolean => {
  const range = sourceRange(node);

  if (range === undefined) {
    return false;
  }

  const raw = markdown.slice(range[0], range[1]);

  return raw === node.value && !fastText.test(raw);
};

const plainBlock = (block: Nodes, markdown: string): boolean => {
  const pending = [...childNodes(block)];

  while (pending.length > 0) {
    const node = pending.pop();

    if (node === undefined) {
      return false;
    }

    if (node.type === "text") {
      if (!plainText(node, markdown)) {
        return false;
      }
    } else if (fastInlineTypes.has(node.type)) {
      pending.push(...childNodes(node));
    } else {
      return false;
    }
  }

  return true;
};

const consumeEdits = (state: FastPathState, start: number, end: number): SourceEdit[] => {
  while ((state.ordered[state.editIndex]?.start ?? Number.POSITIVE_INFINITY) < start) {
    state.editIndex += 1;
  }

  const first = state.editIndex;

  while ((state.ordered[state.editIndex]?.start ?? Number.POSITIVE_INFINITY) < end) {
    state.editIndex += 1;
  }

  return state.ordered.slice(first, state.editIndex);
};

const blockSafe = (parent: Nodes, markdown: string, checked: Set<Nodes>): boolean => {
  if (checked.has(parent)) {
    return true;
  }

  if (!fastBlockTypes.has(parent.type) || !plainBlock(parent, markdown)) {
    return false;
  }

  checked.add(parent);

  return true;
};

const checkTextNode = (
  node: Text,
  parent: Nodes | undefined,
  index: number,
  state: FastPathState,
): void => {
  const range = sourceRange(node);

  if (range === undefined) {
    state.safe = false;

    return;
  }

  const [start, end] = range;
  const edits = consumeEdits(state, start, end);

  if (edits.length === 0) {
    return;
  }

  const safe =
    parent !== undefined &&
    edits.every((edit) => edit.end < end) &&
    (index === 0 || edits.every((edit) => edit.start !== start)) &&
    blockSafe(parent, state.markdown, state.checked);

  if (!safe) {
    state.safe = false;
  }
};

const visitNode = (
  node: Nodes,
  parent: Nodes | undefined,
  index: number,
  state: FastPathState,
): void => {
  if (!state.safe) {
    return;
  }

  if (node.type === "text") {
    checkTextNode(node, parent, index, state);

    return;
  }

  for (const [childIndex, child] of childNodes(node).entries()) {
    visitNode(child, node, childIndex, state);
  }
};

export const canSkipStructuralReparse = (
  original: Root,
  markdown: string,
  edits: SourceEdit[],
): boolean => {
  if (edits.length === 0) {
    return false;
  }

  const state: FastPathState = {
    markdown,
    ordered: edits.toSorted((left, right) => left.start - right.start),
    checked: new Set(),
    editIndex: 0,
    safe: true,
  };

  visitNode(original, undefined, 0, state);

  return state.safe && state.editIndex === state.ordered.length;
};
