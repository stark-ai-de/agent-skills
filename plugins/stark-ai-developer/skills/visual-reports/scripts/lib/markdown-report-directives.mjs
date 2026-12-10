import { error, plain } from "./markdown-fields.mjs";

const applyTextDirective = function applyTextDirective(child, report, single, attributes) {
  attributes(child, []);

  if (child.name !== "caveat" && single.has(child.name)) {
    error(child, `duplicate ${child.name}`);
  }

  single.add(child.name);
  const value = child.children.map(plain).join("");

  if (child.name === "caveat") {
    report.criticalCaveats.push(value);
  } else {
    report[child.name === "next" ? "nextAction" : "takeaway"] = value;
  }
};

const applyTopic = function applyTopic(child, report, { attributes, ids }) {
  const topic = attributes(
    child,
    ["id", "title", "short", "sections"],
    ["id", "title", "sections"],
  );

  if (child.children.length) {
    error(child, "topic uses attributes only");
  }

  const entry = { id: topic.id, title: topic.title, sectionIds: ids(topic.sections) };

  if (topic.short) {
    entry.shortTitle = topic.short;
  }

  report.topics ??= [];
  report.topics.push(entry);
};

export const applyReportDirective = function applyReportDirective(
  child,
  report,
  single,
  { attributes, ids },
) {
  if (["takeaway", "next", "caveat"].includes(child.name)) {
    applyTextDirective(child, report, single, attributes);
  } else if (child.name === "topic") {
    applyTopic(child, report, { attributes, ids });
  } else if (child.name === "source") {
    const source = attributes(
      child,
      ["id", "label", "state", "url", "asOf"],
      ["id", "label", "state"],
    );

    if (child.children.length) {
      error(child, "source uses attributes only");
    }

    report.sources.push({ ...source });
  } else {
    error(child, `unknown directive ${child.name}`);
  }
};
