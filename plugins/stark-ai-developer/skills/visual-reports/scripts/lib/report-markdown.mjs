import { editNotice, originalReport, validateRevision } from "./report-state.mjs";

const markdownValue = function markdownValue(value, depth = 0) {
  const pad = "  ".repeat(depth);

  const md = (v) =>
    String(v)
      .replaceAll(/[\\`*_{}[\]<>#|]/gu, "\\$&")
      .replaceAll("\n", `  \n${pad}  `);

  if (Array.isArray(value)) {
    return value.length
      ? value
          .map(
            (v, i) =>
              `${pad}- ${i + 1}:${v !== null && Object(v) === v ? `\n${markdownValue(v, depth + 1)}` : ` ${md(v)}`}`,
          )
          .join("\n")
      : `${pad}(empty)`;
  }

  if (value !== null && Object(value) === value) {
    return Object.entries(value)
      .map(
        ([k, v]) =>
          `${pad}- ${md(k)}:${
            v !== null && Object(v) === v
              ? `\n${markdownValue(v, depth + 1)}`
              : ` ${md(v === null ? "unknown (null)" : v)}`
          }`,
      )
      .join("\n");
  }

  return `${pad}${md(value)}`;
};

const md = (value) =>
  String(value)
    .replaceAll(/[\\`*_{}[\]<>#|]/gu, "\\$&")
    .replaceAll("\n", "  \n");

const fmt = (value) => (value === null ? "Unbekannt" : String(value));

export const chartText = function chartText(data) {
  if (["before-after", "actual-target"].includes(data.type)) {
    return data.rows
      .map(
        (row) =>
          `${row.label}: ${fmt(row.values[0].value)} ${data.type === "before-after" ? "->" : "/ target"} ${fmt(row.values[1].value)} ${data.unit}`,
      )
      .join("\n");
  }

  if (data.type === "waterfall") {
    return data.rows
      .map(
        (row) =>
          `${row.role.padEnd(5)} ${row.label}: ${row.role === "delta" && row.values[0].value > 0 ? "+" : ""}${row.values[0].value} ${data.unit}`,
      )
      .join("\n");
  }

  return "";
};

/** Compact handoff shared by static HTML and full reader Markdown. */
export const readerStatusLines = function readerStatusLines(report) {
  if (!report.readerStatus) {
    return [];
  }

  const labels = {
    information: "i Information · keine Aufgabe",
    completed: "✓ Umgesetzt · Zusammenfassung",
    "action-required": "→ Aktion erforderlich",
    conditional: "→ Nur unter dieser Bedingung handeln",
  };

  const { state, condition } = report.readerStatus;

  return [
    labels[state],
    ...(condition ? [condition] : []),
    ...(report.nextAction ? [report.nextAction] : []),
  ];
};

const sectionRenderers = {
  bullets(lines, data, escapeInline) {
    lines.push(...data.items.map((value) => `- ${escapeInline(value)}`));
  },

  text(lines, data, escapeInline) {
    lines.push(...data.paragraphs.map(escapeInline));
  },

  chart(lines, data, escapeInline) {
    lines.push(escapeInline(`${data.context} · ${data.unit} · Richtung: ${data.direction}`), "");
    const diagram = chartText(data);

    if (diagram) {
      lines.push("```text", diagram.replaceAll("`", "'"), "```", "");
    }

    lines.push(
      `| Beobachtung ${data.xUnit === undefined ? "" : `| x (${escapeInline(data.xUnit)}) `}| ${data.series.map((v) => escapeInline(v.label)).join(" | ")} |`,
      `| --- ${data.xUnit === undefined ? "" : "| --- "}| ${data.series.map(() => "---").join(" | ")} |`,
      ...data.rows.map(
        (row) =>
          `| ${escapeInline(row.label)} ${data.xUnit === undefined ? "" : `| ${row.x} `}| ${row.values.map((value) => `${escapeInline(fmt(value.value))} ${escapeInline(data.unit)} (${escapeInline(value.state)}; ${escapeInline(value.note)}; ${value.sourceIds.map(escapeInline).join(", ")})`).join(" | ")} |`,
      ),
    );
  },

  statusHistory(lines, data, escapeInline) {
    const known = data.samples.filter((item) => item.status !== "unknown").length;
    const healthy = data.samples.filter((item) => item.status === "healthy").length;
    lines.push(
      `${healthy}/${known} bekannte Stichproben gesund; ${data.samples.length - known} unbekannt. Keine zeitgewichtete Verfügbarkeit.`,
      "",
      "```text",
      data.samples
        .map((item) => ({ healthy: "+", degraded: "~", down: "X", unknown: "?" })[item.status])
        .join(""),
      "```",
      "",
      ...data.samples.map(
        (item) =>
          `- ${escapeInline(item.at)}: ${escapeInline(item.status)} · ${escapeInline(item.note)} · ${item.sourceIds.map(escapeInline).join(", ")}`,
      ),
    );
  },

  timeline(lines, data, escapeInline) {
    const start = Math.min(...data.tasks.map((task) => Date.parse(task.start)));
    const end = Math.max(...data.tasks.map((task) => Date.parse(task.end)));
    const span = end - start || 1;
    lines.push(
      "```text",
      ...data.tasks.map(
        (task) =>
          `${task.label.replaceAll(/[`|\r\n]/gu, " ")} |${" ".repeat(Math.round(((Date.parse(task.start) - start) / span) * 30))}${"=".repeat(Math.max(1, Math.round(((Date.parse(task.end) - Date.parse(task.start)) / span) * 30)))}| ${task.start} -> ${task.end}`,
      ),
      "```",
      "",
      ...data.tasks.map(
        (task) =>
          `- ${escapeInline(task.label)}: ${escapeInline(task.start)} → ${escapeInline(task.end)} · ${escapeInline(task.owner)} · ${task.progress === null ? "Fortschritt unbekannt" : `${task.progress}%`}`,
      ),
      ...data.dependencies.map(
        (edge) => `- Abhängigkeit: ${escapeInline(edge.from)} → ${escapeInline(edge.to)}`,
      ),
    );
  },

  diagram(lines, data, escapeInline) {
    lines.push(
      escapeInline(data.description),
      "",
      "```mermaid",
      data.source.replaceAll("`", "'"),
      "```",
    );
  },
};

const appendMarkdownSection = function appendMarkdownSection(lines, section, escapeInline) {
  lines.push(
    `## ${escapeInline(section.title)}`,
    "",
    ...section.caveats.map((value) => `> Hinweis: ${escapeInline(value)}`),
  );
  const { data } = section;

  if (Object.hasOwn(sectionRenderers, section.kind)) {
    sectionRenderers[section.kind](lines, data, escapeInline);
  } else {
    lines.push(escapeInline(data));
  }

  for (const detail of section.details ?? []) {
    lines.push(
      "",
      `### ${escapeInline(detail.title)}`,
      "",
      ...detail.items.map((item) => `- ${escapeInline(item)}`),
    );
  }

  lines.push(
    "",
    `Quellen: ${section.sourceIds.map(escapeInline).join(", ") || "Keine zugeordnet"}`,
    "",
  );
};

/** Reader Markdown is shared by Node exports and the embedded browser runtime. */
export const readerMarkdown = function readerMarkdown(report, escapeInline = md) {
  const lines = [];

  if (report.readerStatus) {
    lines.push(...readerStatusLines(report).map(escapeInline), "");
  } else if (report.nextAction) {
    lines.push(`**Nächster Schritt:** ${escapeInline(report.nextAction)}`, "");
  }

  for (const section of report.sections) {
    appendMarkdownSection(lines, section, escapeInline);
  }

  lines.push(
    "## Quellen",
    "",
    ...report.sources.map(
      (source) =>
        `- ${escapeInline(source.id)}: ${escapeInline(source.label)} · ${escapeInline(source.state)}${source.url ? ` · <${source.url.replaceAll(/[<>]/gu, (character) => encodeURIComponent(character))}>` : ""}${source.asOf ? ` · ${escapeInline(source.asOf)}` : ""}`,
    ),
  );

  return lines.join("\n");
};

export const stateMarkdown = function stateMarkdown(report) {
  validateRevision(report);

  const original = report.editing
    ? `\n## Original snapshot (editing.original; unchanged)\n\n${markdownValue(report.editing.original)}\n`
    : "";

  const typed = JSON.stringify({ current: report, original: originalReport(report) }, null, 2);

  const fence = "`".repeat(
    Math.max(3, ...[...typed.matchAll(/`+/gu)].map((run) => run[0].length + 1)),
  );

  return `# ${markdownValue(report.title.replaceAll(/[\r\n]/gu, " "))}\n\n${markdownValue(report.takeaway)}\n\n${report.criticalCaveats.map((v) => `> Hinweis: ${markdownValue(v)}`).join("\n\n")}\n\n${editNotice(report)}\n\n${readerMarkdown(report)}\n\n## Complete, unfiltered current field index\n\nCurrent working state; filters and presentation never prune the export. User edits are not source verification.\n\n${markdownValue(report)}\n${original}\n\n## Canonical typed snapshots (JSON)\n\n${fence}json\n${typed}\n${fence}\n`;
};
