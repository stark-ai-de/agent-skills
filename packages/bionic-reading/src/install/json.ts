import { applyEdits, modify, parse, parseTree } from 'jsonc-parser';
import type { Node, ParseError } from 'jsonc-parser';

function duplicateProperty(node: Node, path: string[] = []): string | null {
  if (node.type === "object") {
    const seen = new Set<string>();

    for (const property of node.children ?? []) {
      const key = String(property.children?.[0]?.value ?? "");

      if (seen.has(key)) {return [...path, key].join(".");}
      seen.add(key);
      const nested = property.children?.[1];

      if (nested) {
        const duplicate = duplicateProperty(nested, [...path, key]);

        if (duplicate) {return duplicate;}
      }
    }
  } else
    {for (const child of node.children ?? []) {
      const duplicate = duplicateProperty(child, path);
      if (duplicate) return duplicate;
    }}
  return null;
}

export function parseObject(source: string, allowComments: boolean): Record<string, unknown> {
  const errors: ParseError[] = [];
  const options = { allowTrailingComma: allowComments, disallowComments: !allowComments };
  const tree = parseTree(source, errors, options);

  if (!tree || tree.type !== "object" || errors.length) {throw new Error("invalid-json");}
  const duplicate = duplicateProperty(tree);

  if (duplicate) {throw new Error(`duplicate-key:${duplicate}`);}
  return parse(source, [], options) as Record<string, unknown>;
}

export function setJsonValue(
  source: string,
  jsonPath: (string | number)[],
  value: unknown,
): string {
  return applyEdits(
    source,
    modify(source, jsonPath, value, {
      formattingOptions: {
        insertSpaces: true,
        tabSize: 2,
        eol: source.includes("\r\n") ? "\r\n" : "\n",
      },
    }),
  );
}
