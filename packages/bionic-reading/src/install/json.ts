import { isDeepStrictEqual } from "node:util";
import {
  applyEdits,
  createScanner,
  SyntaxKind,
  findNodeAtLocation,
  getNodeValue,
  modify,
  parseTree,
} from "jsonc-parser";
import type { Edit, Node, ParseError } from "jsonc-parser";

const children = (node: Node) => node.children ?? [];

const checkProperties = (node: Node, prefix: string[]) => {
  const seen = new Set<string>();

  for (const property of children(node)) {
    const [keyNode, value] = children(property);
    const key = String(keyNode?.value ?? "");
    const location = [...prefix, key];

    if (seen.has(key)) {
      throw new Error(`duplicate-key:${location.join(".")}`);
    }

    seen.add(key);

    if (value) {
      checkDuplicates(value, location);
    }
  }
};

const checkDuplicates = (node: Node, prefix: string[]) => {
  if (node.type === "object") {
    checkProperties(node, prefix);

    return;
  }

  for (const child of children(node)) {
    checkDuplicates(child, prefix);
  }
};

export const parseObject = (
  source: string,
  allowComments: boolean,
): ReturnType<typeof getNodeValue> => {
  const errors: ParseError[] = [];
  const options = { allowTrailingComma: allowComments, disallowComments: !allowComments };
  const tree = parseTree(source, errors, options);

  if (!tree || tree.type !== "object" || errors.length) {
    throw new Error("invalid-json");
  }

  checkDuplicates(tree, []);

  return getNodeValue(tree);
};

export const commaBetween = (source: string, start: number, end: number): Edit[] => {
  const scanner = createScanner(source.slice(start, end), true);

  return scanner.scan() === SyntaxKind.CommaToken
    ? [{ offset: start + scanner.getTokenOffset(), length: 1, content: "" }]
    : [];
};

const removeProperty = (source: string, key: string): Edit[] => {
  const tree = parseTree(source);
  const property = tree && findNodeAtLocation(tree, [key])?.parent;

  if (!property || !tree?.children) {
    return [];
  }

  const index = tree.children.indexOf(property);
  const previous = tree.children[index - 1];
  const end = property.offset + property.length;

  const separator = previous
    ? commaBetween(source, previous.offset + previous.length, property.offset)
    : commaBetween(source, end, tree.offset + tree.length - 1);

  return [...separator, { offset: property.offset, length: property.length, content: "" }];
};

export const setJsonProperty = (
  source: string,
  key: string,
  value: Parameters<typeof modify>[2],
): string => {
  const edits =
    value === undefined ? removeProperty(source, key) : modify(source, [key], value, {});

  const updated = applyEdits(source, edits);
  const expected = { ...parseObject(source, false) };

  if (value === undefined) {
    Reflect.deleteProperty(expected, key);
  } else {
    expected[key] = value;
  }

  if (!isDeepStrictEqual({ ...parseObject(updated, false) }, expected)) {
    throw new Error("Claude settings could not be edited without changing unrelated values.");
  }

  return updated;
};
