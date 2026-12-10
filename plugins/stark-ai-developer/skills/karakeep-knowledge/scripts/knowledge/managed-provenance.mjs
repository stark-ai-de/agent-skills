import { KnowledgeError, requireThat } from "./knowledge-input.mjs";

const fence = String.fromCodePoint(96).repeat(3);
const label = `## Karakeep knowledge provenance\n${fence}json\n`;

const parseProvenance = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    throw new KnowledgeError("conflict", "Malformed managed provenance JSON.");
  }
};

export const splitNote = (note = "") => {
  const text = note ?? "";
  const start = text.indexOf(label);

  if (start === -1) {
    return { prefix: text, section: null, suffix: "", meta: null };
  }

  requireThat(
    !text.includes(label, start + label.length),
    "conflict",
    "Duplicate managed provenance sections.",
  );

  const end = text.indexOf(`\n${fence}`, start + label.length);

  requireThat(end !== -1, "conflict", "Malformed managed provenance section.");

  const meta = parseProvenance(text.slice(start + label.length, end));

  return {
    prefix: text.slice(0, start),
    section: text.slice(start, end + 4),
    suffix: text.slice(end + 4),
    meta,
  };
};

export const section = (meta) => `${label}${JSON.stringify(meta, null, 2)}\n${fence}`;

export const fields = (bookmark) => ({
  title: bookmark.title ?? null,
  text: bookmark.content?.type === "text" ? bookmark.content.text : null,
  section: splitNote(bookmark.note).section,
});

export const projectMembership = (record, policy) => ({
  project: policy.repo?.id ?? null,
  projects: [...new Set([...(record?.projects ?? []), ...(policy.repo ? [policy.repo.id] : [])])],
});

const change = (patch, current, field, desiredValue) => {
  if (field === "section") {
    const { prefix, suffix } = splitNote(current.note);

    patch.note = prefix + desiredValue + suffix;
  } else {
    patch[field] = desiredValue;
  }
};

export const delta = (item, current, record) => {
  requireThat(record?.owned, "conflict", "Managed field ownership is not established.");

  const seen = fields(current);
  const desired = { title: item.title, text: item.text, section: section(item.meta) };
  const patch = {};

  for (const field of ["title", "text", "section"]) {
    if (field === "text" && item.kind === "source") {
      continue;
    }

    requireThat(
      seen[field] === record.fields[field] || seen[field] === desired[field],
      "conflict",
      `Human edits conflict with the managed ${field} field.`,
    );

    if (seen[field] !== desired[field]) {
      change(patch, current, field, desired[field]);
    }
  }

  return { before: seen, desired, patch };
};
