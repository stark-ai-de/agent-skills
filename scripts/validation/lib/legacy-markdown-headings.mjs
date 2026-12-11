import { commonMarkIndent } from "./legacy-markdown-containers.mjs";
import { scanMarkdown } from "./legacy-markdown-scan.mjs";

const materialHeadings = ["Deterministic Assertions", "Expected Behavior"];
const normalize = (value) => String(value).replaceAll(/\s+/gu, " ").trim();

const atxHeading = (line) => {
  const indent = commonMarkIndent(line);

  if (indent.columns > 3) {
    return null;
  }

  const candidate = line.slice(indent.offset);
  const match = /^(?<delimiters>#{1,6})(?:[ \t]+(?<heading>.*)|[ \t]*)$/u.exec(candidate);

  if (!match) {
    return null;
  }

  const { delimiters, heading = "" } = match.groups;
  const text = heading.replace(/[ \t]+#+[ \t]*$/u, "").trim();

  return text ? { level: delimiters.length, text } : null;
};

const sectionEnd = (headings, start, level) => {
  for (let cursor = start; cursor < headings.length; cursor += 1) {
    const next = headings[cursor];

    if (next && next.level <= level) {
      return cursor;
    }
  }

  return headings.length;
};

export const headingSectionRecords = (text, heading) => {
  const lines = scanMarkdown(text);
  const rawLines = text.split(/\r?\n/u);
  const headings = lines.map(atxHeading);
  const normalizedHeading = normalize(heading);
  const matches = [];

  for (const [index, match] of headings.entries()) {
    if (!match || normalize(match.text) !== normalizedHeading) {
      continue;
    }

    const start = index + 1;
    const end = sectionEnd(headings, start, match.level);
    matches.push({
      content: lines.slice(start, end).join("\n"),
      end,
      rawContent: rawLines.slice(start, end).join("\n"),
      start,
    });
  }

  return matches;
};

const markdownListItems = (section) => {
  const items = [];
  let current = null;

  for (const line of section.split(/\r?\n/u)) {
    const item = /^\s*-\s+(?<text>.+)$/u.exec(line);

    if (item) {
      if (current !== null) {
        items.push(normalize(`- ${current}`));
      }

      current = item.groups.text;
      continue;
    }

    if (current !== null && line.trim()) {
      current += ` ${line.trim()}`;
    }
  }

  if (current !== null) {
    items.push(normalize(`- ${current}`));
  }

  return items;
};

export const materialUnits = (sourcePath, text, errors) => {
  const units = [];

  for (const heading of materialHeadings) {
    const sections = headingSectionRecords(text, heading);

    if (sections.length > 1) {
      errors.push(
        `${sourcePath}: source heading ${JSON.stringify(heading)} must exist at most once`,
      );
      continue;
    }

    if (sections.length === 1) {
      const items = markdownListItems(sections[0].content);

      for (const marker of items) {
        units.push({ heading, marker });
      }
    }
  }

  if (units.length === 0) {
    errors.push(`${sourcePath}: legacy source has no material assertion or behavior units`);
  }

  return units;
};
