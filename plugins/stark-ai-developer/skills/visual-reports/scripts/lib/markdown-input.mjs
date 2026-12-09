import { applyReportDirective } from "./markdown-report-directives.mjs";
import { parseSection } from "./markdown-section-input.mjs";
// Bounded Markdown adapter, not MDX. SPDX-License-Identifier: Apache-2.0
import { parseMarkdownTree } from "../../assets/vendor/generator.mjs";
import { validateReport } from "../render-report.mjs";
import { templates } from "./templates.mjs";
import { error, plain } from "./markdown-fields.mjs";

const attributes = function attributes(node, allowed, required = []) {
  const a = node.attributes ?? {};

  for (const key of Object.keys(a)) {
    if (!allowed.includes(key)) {
      error(node, `unsupported attribute ${key}`);
    }
  }

  for (const key of required) {
    if (a[key] === undefined || !a[key].trim()) {
      error(node, `missing attribute ${key}`);
    }
  }

  return a;
};

const ids = (value) =>
  (value ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

const applyReportTitle = function applyReportTitle(child, report, single) {
  if (single.has("title")) {
    error(child, "duplicate report title");
  }

  single.add("title");
  report.title = plain(child);
};

const applyChildren = function applyChildren(node, report) {
  const single = new Set();

  for (const child of node.children) {
    if (child.type === "heading" && child.depth === 1) {
      applyReportTitle(child, report, single);
      continue;
    }

    if (child.type === "leafDirective") {
      applyReportDirective(child, report, single, { attributes, ids });
    } else if (child.type === "containerDirective") {
      report.sections.push(parseSection(child, { attributes, ids }));
    } else {
      error(
        child,
        `unexpected ${child.type}; no prose or executable markup outside registered blocks`,
      );
    }
  }
};

const reportContainer = function reportContainer(input) {
  const boxed = new Object(input);

  if (
    input === boxed ||
    Object.getPrototypeOf(boxed) !== String.prototype ||
    input.length > 2_000_000
  ) {
    throw new TypeError("Markdown input must be a string below 2 MB");
  }

  const root = parseMarkdownTree(input);
  const [node] = root.children;

  if (root.children.length !== 1 || node.type !== "containerDirective" || node.name !== "report") {
    error(root, "exactly one :::report container required");
  }

  return node;
};

export const parseMarkdown = function parseMarkdown(input) {
  const node = reportContainer(input);

  const a = attributes(
    node,
    ["id", "type", "profile", "style", "goal", "presentation"],
    ["id", "type", "profile"],
  );

  const report = {
    schemaVersion: 2,
    id: a.id,
    title: "",
    takeaway: "",
    goal: a.goal ?? templates[a.type]?.goal,
    reportType: a.type,
    domainProfile: a.profile,
    style: a.style ?? "current",
    nextAction: "",
    criticalCaveats: [],
    sources: [],
    sections: [],
  };

  if (a.presentation !== undefined) {
    report.presentation = a.presentation;
  }

  applyChildren(node, report);

  return validateReport(report);
};
