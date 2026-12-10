export const error = (node, message) => {
  throw new TypeError(`Markdown line ${node.position?.start.line ?? "?"}: ${message}`);
};

export const plain = function plain(node) {
  if (
    node.type === "textDirective" &&
    !node.children.length &&
    !Object.keys(node.attributes ?? {}).length
  ) {
    return `:${node.name}`;
  }

  if (["text", "inlineCode"].includes(node.type)) {
    return node.value;
  }

  if (["strong", "emphasis", "paragraph", "tableCell", "heading"].includes(node.type)) {
    return node.children.map(plain).join("");
  }

  error(node, `unsupported ${node.type}; use plain text, emphasis or inline code`);
};

export const table = function table(node) {
  if (node.children?.length !== 1 || node.children[0].type !== "table") {
    error(node, "one GFM table required (including separator row)");
  }

  const [head, ...rows] = node.children[0].children;
  const names = head.children.map(plain);

  if (new Set(names).size !== names.length) {
    error(node, "duplicate table columns");
  }

  return rows.map((row) => {
    if (row.children.length !== names.length) {
      error(row, "table column count mismatch");
    }

    return Object.fromEntries(names.map((name, i) => [name, plain(row.children[i])]));
  });
};

export const columns = function columns(node, rows, allowed, required) {
  if (!rows.length) {
    error(node, "nonempty table required");
  }

  const keys = Object.keys(rows[0]);

  if (keys.some((x) => !allowed.includes(x)) || required.some((x) => !keys.includes(x))) {
    error(
      node,
      `expected columns ${required.join(", ")}; optional ${allowed.filter((x) => !required.includes(x)).join(", ")}`,
    );
  }
};

export const numeric = function numeric(node, value) {
  if (value === "null") {
    return null;
  }

  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/u.test(value)) {
    error(node, `explicit finite number or null required, received ${JSON.stringify(value)}`);
  }

  const result = Number(value);

  if (!Number.isFinite(result)) {
    error(node, "non-finite number");
  }

  return result;
};
