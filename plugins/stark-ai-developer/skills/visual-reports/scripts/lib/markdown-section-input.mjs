import { parseChartDirective } from "./markdown-chart-input.mjs";
import { columns, error, numeric, plain, table } from "./markdown-fields.mjs";

const list = function list(node) {
  if (node.children.length !== 1 || node.children[0].type !== "list") {
    error(node, "one bullet list required");
  }

  return node.children[0].children.map((item) => {
    if (item.children.length !== 1 || item.children[0].type !== "paragraph") {
      error(item, "one text paragraph per item; nested lists are not supported");
    }

    return plain(item.children[0]);
  });
};

const parseModel = function parseModel(node, attributes) {
  attributes(node, []);

  if (
    node.children.length !== 1 ||
    node.children[0].type !== "code" ||
    node.children[0].lang !== "json"
  ) {
    error(node, "model requires one fenced json section");
  }

  try {
    return JSON.parse(node.children[0].value);
  } catch (error_) {
    error(node, error_.message);
  }
};

const parseDiagram = function parseDiagram(node, attributes) {
  const [code] = node.children;

  if (node.children.length !== 1 || code.type !== "code" || code.lang !== "mermaid") {
    error(node, "one mermaid code fence required");
  }

  return { source: code.value, description: attributes.description };
};

const parseStatusHistory = function parseStatusHistory(node, a, ids) {
  const rows = table(node);
  columns(node, rows, ["at", "status", "sources", "note"], ["at", "status", "sources", "note"]);

  return {
    context: a.context,
    samples: rows.map((r) => ({
      at: r.at,
      status: r.status,
      sourceIds: ids(r.sources),
      note: r.note,
    })),
  };
};

const parseTimeline = function parseTimeline(node, ids) {
  const rows = table(node);
  columns(
    node,
    rows,
    ["id", "label", "owner", "start", "end", "progress", "dependsOn"],
    ["id", "label", "owner", "start", "end", "progress", "dependsOn"],
  );

  return {
    tasks: rows.map(({ dependsOn, ...r }) => ({ ...r, progress: numeric(node, r.progress) })),
    dependencies: rows.flatMap((r) => ids(r.dependsOn).map((from) => ({ from, to: r.id }))),
  };
};

const blockParsers = new Map([
  ["bullets", (node) => ({ items: list(node) })],
  ["diagram", parseDiagram],
  [
    "chart",
    (node, a, ids) => parseChartDirective(node, a, { error, table, columns, numeric, ids }),
  ],
  ["statusHistory", parseStatusHistory],
  ["timeline", (node, _attributes, ids) => parseTimeline(node, ids)],
]);

export const parseSection = function parseSection(node, { attributes, ids }) {
  if (node.name === "model") {
    return parseModel(node, attributes);
  }

  const common = ["id", "title", "sources", "icon"];

  const extras = {
    bullets: [],
    chart: ["type", "unit", "context", "direction", "series", "xUnit"],
    diagram: ["description"],
    timeline: [],
    statusHistory: ["context"],
  };

  if (!Object.hasOwn(extras, node.name)) {
    error(
      node,
      `unsupported block ${node.name}; use a model directive for other registered blocks`,
    );
  }

  const a = attributes(node, [...common, ...extras[node.name]], ["id", "title"]);

  const s = {
    id: a.id,
    title: a.title,
    kind: node.name,
    sourceIds: ids(a.sources),
    caveats: [],
    data: {},
  };

  if (a.icon) {
    s.icon = a.icon;
  }

  s.data = blockParsers.get(node.name)(node, a, ids);

  return s;
};
