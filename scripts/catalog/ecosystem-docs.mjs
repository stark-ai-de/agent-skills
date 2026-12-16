import { relations, solidRelations } from "./ecosystem.mjs";

const code = (name) => `\`${name}\``;
const link = (node) => (node.url ? `[${node.name}](${node.url})` : node.name);

const linesFor = (node) =>
  Object.entries(node.uses).flatMap(([kind, refs]) => {
    const arrow = solidRelations.includes(kind) ? " -->" : " -.->";

    return refs.map((ref) => `  n_${ref}${arrow}|${relations[kind]}| n_${node.id}`);
  });

export const renderGraph = (nodes) => {
  const lines = nodes.map((node) => {
    const suffix = ["Planned", "Candidate"].includes(node.status)
      ? ` · ${node.status}`
      : ` · ${node.kind}`;

    return `  n_${node.id}["${node.name}${suffix}"]`;
  });

  return ["flowchart LR", ...lines, ...nodes.flatMap(linesFor)];
};

const table = (values) => `| ${values.join(" | ")} |`;

// Show indirect requirements through bundled content and services. Stop at package boundaries.
const requirements = (nodes, product) => {
  const cells = new Map();
  const queue = new Set([product]);

  const lookup = new Map(nodes.map((node) => [node.id, node]));

  const record = (kind, ref) => {
    if (!cells.has(ref)) {
      cells.set(ref, new Set());
    }

    cells.get(ref).add(kind);

    const entry = lookup.get(ref);

    if (["runtime", "includes"].includes(kind) && !["External", "Package"].includes(entry.kind)) {
      queue.add(entry);
    }
  };

  for (const node of queue) {
    for (const [kind, refs] of Object.entries(node.uses)) {
      for (const ref of refs) {
        record(kind, ref);
      }
    }
  }

  return new Map(
    [...cells].map(([ref, kinds]) => [
      ref,
      Object.entries(relations)
        .filter(([kind]) => kinds.has(kind))
        .map(([, label]) => label)
        .join(", "),
    ]),
  );
};

const matrix = (nodes) => {
  const columns = nodes.filter(
    (node) => ["Plugin", "Distribution"].includes(node.kind) || node.id === "catalog",
  );

  const data = columns.map((node) => requirements(nodes, node));
  const rows = nodes.filter((node) => data.some((column) => column.has(node.id)));

  return [
    table(["Input", ...columns.map((node) => node.name)]),
    table(["---", ...columns.map(() => ":---:")]),
    ...rows.map((entry) =>
      table([entry.name, ...data.map((column) => column.get(entry.id) ?? "")]),
    ),
  ];
};

export const overview = (nodes) =>
  [
    "# stark AI ecosystem",
    "",
    "<!-- Generated from catalog/ecosystem.json and public manifests. Run pnpm run sync:ecosystem. -->",
    "",
    "[Interactive map](https://stark-ai-de.github.io/agent-skills/ecosystem/) · [Skills and plugins](skills-and-plugins.md) · [Distribution](distribution.md) · [Shared packages](shared-packages.md)",
    "",
    "Arrows point from a dependency to its consumer. Solid lines show source, included content and runtime dependencies. Dotted lines distinguish CI, optional integrations, references and plans. A listing URL identifies a catalog entry. It does not attest approval or availability in every account.",
    "",
    "```mermaid",
    ...renderGraph(nodes),
    "```",
    "",
    "## Product dependencies",
    "",
    "The matrix includes dependencies reached through a bundled skill or service. When an input has several relationship types, all are listed. Build tools run during development. A blank cell means no relationship is recorded at this level. The graph above also covers tooling and library internals.",
    "",
    ...matrix(nodes),
    "",
    "## Public directory",
    "",
    ...nodes.map(
      (node) =>
        `- **${link(node)}** · ${[node.kind, node.status, node.license, node.note].filter(Boolean).join(" · ")} — ${node.description}`,
    ),
    "",
    "## Bundled skills",
    "",
    ...nodes
      .filter((n) => n.members)
      .map((n) => `- **${n.name}** — ${n.members.map(code).join(", ")}`),
    "",
  ].join("\n");
