import { isDeepStrictEqual } from "node:util";
import {
  applyEdits,
  createScanner,
  findNodeAtLocation,
  modify,
  parseTree,
  SyntaxKind,
} from "jsonc-parser";
import type { Edit, Node } from "jsonc-parser";
import { parseObject } from "./json.js";

const commaBetween = (source: string, start: number, end: number): Edit[] => {
  const scanner = createScanner(source.slice(start, end), true);

  return scanner.scan() === SyntaxKind.CommaToken
    ? [{ offset: start + scanner.getTokenOffset(), length: 1, content: "" }]
    : [];
};

const removal = (source: string, array: Node, entries: Node[], index: number) => {
  const item = entries[index];

  if (!item) {
    throw new Error("Missing owned instruction entry.");
  }

  const previous = entries[index - 1];
  const end = item.offset + item.length;

  const separator = previous
    ? commaBetween(source, previous.offset + previous.length, item.offset)
    : commaBetween(source, end, array.offset + array.length - 1);

  return [...separator, { offset: item.offset, length: item.length, content: "" }];
};

const entryEdits = (source: string, array: Node | undefined, entry: string, remove: boolean) => {
  if (!array) {
    return modify(source, ["instructions"], [entry], {});
  }

  const entries = array.children ?? [];

  if (remove) {
    return removal(
      source,
      array,
      entries,
      entries.findIndex((item) => item.value === entry),
    );
  }

  const last = entries.at(-1);
  const offset = last ? last.offset + last.length : array.offset + 1;

  return [{ offset, length: 0, content: `${last ? "," : ""}${JSON.stringify(entry)}` }];
};

export const editInstructionEntry = (
  source: string,
  entry: string,
  remove: boolean,
  commented: boolean,
): string => {
  const original = parseObject(source, commented);
  const tree = parseTree(source);
  const array = tree && findNodeAtLocation(tree, ["instructions"]);
  const previous: unknown[] = original.instructions ?? [];
  const expected = remove ? previous.filter((value) => value !== entry) : [...previous, entry];
  const edits = entryEdits(source, array, entry, remove);
  const updated = applyEdits(source, edits);
  const actual = parseObject(updated, commented);

  if (!isDeepStrictEqual({ ...actual }, { ...original, instructions: expected })) {
    throw new Error(
      "OpenCode instructions could not be edited without changing unrelated settings.",
    );
  }

  return updated;
};
