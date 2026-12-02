import type { Nodes, Root } from "mdast";
import type { SourceEdit } from "./markdown-ast.js";
import { childNodes } from "./markdown-ast.js";

interface MutableParent {
  children: Nodes[];
}

export interface GeneratedSpan {
  start: number;
  end: number;
}

export interface AppliedEdits {
  candidate: string;
  spans: GeneratedSpan[];
}

const spanKey = (span: GeneratedSpan) => `${span.start}:${span.end}`;

export const applyEdits = (markdown: string, edits: SourceEdit[]): AppliedEdits => {
  const ordered = edits.toSorted((left, right) => left.start - right.start);
  const chunks: string[] = [];
  const spans: GeneratedSpan[] = [];
  let sourceOffset = 0;
  let candidateOffset = 0;

  for (const edit of ordered) {
    const source = markdown.slice(sourceOffset, edit.start);

    chunks.push(source, edit.replacement);
    candidateOffset += source.length;
    spans.push({ start: candidateOffset, end: candidateOffset + edit.replacement.length });
    candidateOffset += edit.replacement.length;
    sourceOffset = edit.end;
  }

  chunks.push(markdown.slice(sourceOffset));

  return { candidate: chunks.join(""), spans };
};

const generatedKey = (node: Nodes, generated: Set<string>): string | undefined => {
  const { position } = node;

  if (
    node.type !== "strong" ||
    position?.start.offset === undefined ||
    position.end.offset === undefined
  ) {
    return undefined;
  }

  const key = `${position.start.offset}:${position.end.offset}`;

  return generated.has(key) ? key : undefined;
};

const unwrapGenerated = (node: Nodes, generated: Set<string>, found: Set<string>): void => {
  if (!("children" in node)) {
    return;
  }

  const normalized: Nodes[] = [];

  for (const child of node.children) {
    const key = generatedKey(child, generated);

    if (key === undefined) {
      unwrapGenerated(child, generated, found);
      normalized.push(child);
    } else {
      found.add(key);
      // SAFETY: generatedKey returns a value only for a positioned strong parent.
      const generatedStrong = child as MutableParent;

      normalized.push(...generatedStrong.children);
    }
  }

  // SAFETY: The children-in-node guard establishes the unist Parent contract.
  const parent = node as MutableParent;

  parent.children = normalized;
};

const stripPositions = (node: Nodes): void => {
  delete node.position;

  for (const child of childNodes(node)) {
    stripPositions(child);
  }
};

const coalesceText = (node: Nodes): void => {
  if (!("children" in node)) {
    return;
  }

  const coalesced: Nodes[] = [];

  for (const child of node.children) {
    coalesceText(child);

    const previous = coalesced.at(-1);

    if (previous?.type === "text" && child.type === "text") {
      previous.value += child.value;
    } else {
      coalesced.push(child);
    }
  }

  // SAFETY: The children-in-node guard establishes the unist Parent contract.
  const parent = node as MutableParent;

  parent.children = coalesced;
};

export const isStructurallySafe = (
  original: Root,
  candidate: Root,
  spans: GeneratedSpan[],
): boolean => {
  const generated = new Set(spans.map(spanKey));
  const found = new Set<string>();
  const originalCopy = structuredClone(original);
  const candidateCopy = structuredClone(candidate);

  unwrapGenerated(candidateCopy, generated, found);
  stripPositions(originalCopy);
  stripPositions(candidateCopy);
  coalesceText(originalCopy);
  coalesceText(candidateCopy);

  return (
    found.size === generated.size && JSON.stringify(originalCopy) === JSON.stringify(candidateCopy)
  );
};
