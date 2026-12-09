import fs from "node:fs";

const parseCatalogRow = function parseCatalogRow(line) {
  const cells = line
    .split("|")
    .slice(1, -1)
    .map((cell) => cell.trim());

  if (cells.length !== 5) {
    return null;
  }

  const [short, status, gist, long, guide] = cells;

  const shortMatch =
    /^\[ADR-(?<id>\d{4})\]\(adrs\/(?<stem>[a-z0-9]+(?:-[a-z0-9]+)*)\.short\.md\)$/u.exec(short);

  const longMatch =
    /^\[Long, canonical\]\(adrs\/(?<stem>[a-z0-9]+(?:-[a-z0-9]+)*)\.long\.md\)$/u.exec(long);

  const guideMatch = /^\[Guide\]\(adrs\/(?<stem>[a-z\d]+(?:-[a-z\d]+)*)\.guide\.md\)$/u.exec(guide);

  if (!shortMatch || !longMatch || !guideMatch) {
    return null;
  }

  return {
    id: shortMatch.groups.id,
    stems: [shortMatch.groups.stem, longMatch.groups.stem, guideMatch.groups.stem],
    status,
    gist,
  };
};

const verifyCatalogRow = function verifyCatalogRow(row, record, state, addError) {
  const { id, stems, status, gist } = row;

  if (stems.some((stem) => stem !== record.stem)) {
    addError(`docs/adrs.md: ADR-${id} index links must target one matching triplet`);
  }

  const { Status, Gist, Category } = record.variants.get("short")?.metadata ?? {};

  if (status !== Status) {
    addError(`docs/adrs.md: ADR-${id} Status differs from metadata`);
  }

  if (gist !== Gist) {
    addError(`docs/adrs.md: ADR-${id} Gist differs from metadata`);
  }

  if (state.category !== Category) {
    addError(`docs/adrs.md: ADR-${id} is grouped under the wrong category`);
  }
};

const registerCatalogRow = function registerCatalogRow(row, records, state, addError) {
  const record = records.get(row.id);

  if (!record) {
    addError(`docs/adrs.md: orphan ADR-${row.id} index row`);

    return;
  }

  if (state.seen.has(row.id)) {
    addError(`docs/adrs.md: duplicate ADR-${row.id} index row`);
  }

  state.seen.add(row.id);
  verifyCatalogRow(row, record, state, addError);

  if (state.previousId && row.id.localeCompare(state.previousId) <= 0) {
    addError(`docs/adrs.md: ${state.category} rows must be sorted by ADR ID`);
  }

  state.previousId = row.id;
};

const inspectCatalogRows = function inspectCatalogRows(text, records, addError) {
  const state = { category: null, previousId: null, seen: new Set() };

  for (const line of text.split("\n")) {
    if (line.startsWith("### ")) {
      state.category = line.slice(4);
      state.previousId = null;
      continue;
    }

    if (!line.startsWith("| [ADR-")) {
      continue;
    }

    const row = parseCatalogRow(line);

    if (!row) {
      addError(`docs/adrs.md: malformed ADR index row "${line}"`);
      continue;
    }

    registerCatalogRow(row, records, state, addError);
  }

  return state.seen;
};

export const validateCatalog = function validateCatalog(
  records,
  { catalogPath, categories, addError },
) {
  if (!fs.existsSync(catalogPath)) {
    addError("docs/adrs.md is missing");

    return;
  }

  const text = fs.readFileSync(catalogPath, "utf-8");

  if (/[ \t]+$/mu.test(text)) {
    addError("docs/adrs.md: trailing whitespace is not allowed");
  }

  const headings = [...text.matchAll(/^### (?<title>.+)$/gmu)].map((match) => match.groups.title);

  if (headings.join("\n") !== categories.join("\n")) {
    addError("docs/adrs.md: category headings must appear once in the approved order");
  }

  const seen = inspectCatalogRows(text, records, addError);

  for (const id of records.keys()) {
    if (!seen.has(id)) {
      addError(`docs/adrs.md: missing ADR-${id} index row`);
    }
  }

  if (seen.size !== records.size) {
    addError("docs/adrs.md: index size does not match the ADR inventory");
  }
};
