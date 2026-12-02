import { applyEdits, getNodeValue, modify, parseTree } from "jsonc-parser";
import type { Node, ParseError } from "jsonc-parser";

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

export const parseObject = (source: string, allowComments: boolean) => {
  const errors: ParseError[] = [];
  const options = { allowTrailingComma: allowComments, disallowComments: !allowComments };
  const tree = parseTree(source, errors, options);

  if (!tree || tree.type !== "object" || errors.length) {
    throw new Error("invalid-json");
  }

  checkDuplicates(tree, []);

  return getNodeValue(tree);
};

export const setJsonValue = (
  source: string,
  jsonPath: (string | number)[],
  value: Parameters<typeof modify>[2],
): string =>
  applyEdits(
    source,
    modify(source, jsonPath, value, {
      formattingOptions: {
        insertSpaces: true,
        tabSize: 2,
        eol: source.includes("\r\n") ? "\r\n" : "\n",
      },
    }),
  );
