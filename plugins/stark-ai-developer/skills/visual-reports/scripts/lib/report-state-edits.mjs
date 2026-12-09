import { copy, equal, requireState, withoutRevision } from "./report-state-values.mjs";

const applyStyleChanges = (original, current, expected, changes) => {
  if (current.style === undefined) {
    delete expected.style;
  } else {
    requireState(["current", "balanced", "calm"].includes(current.style), "Invalid working style");
    expected.style = current.style;
  }

  const originalStyle = original.style ?? "current";
  const currentStyle = current.style ?? "current";

  if (originalStyle !== currentStyle) {
    changes.push({
      sectionId: null,
      targetId: "report",
      field: "style",
      before: originalStyle,
      after: currentStyle,
      state: "user-edited",
      sourceIds: [],
    });
  }
};

const recordFields = ({ section, target, original, current }, fields, changes) => {
  for (const [field, valid] of Object.entries(fields)) {
    const after = current[field];
    const before = original[field];

    requireState(valid(after), `Invalid edited ${section.kind}.${field}`);
    target[field] = after;

    if (!equal(before, after)) {
      changes.push({
        sectionId: section.id,
        targetId: original.id ?? section.id,
        field,
        before,
        after,
        state: "user-edited",
        sourceIds: copy(section.sourceIds),
      });
    }
  }
};

const itemEdits = {
  board: {
    key: "cards",
    fields: (section) => ({ column: (value) => section.data.columns.includes(value) }),
  },
  flags: {
    key: "flags",
    fields: () => ({
      enabled: (value) => value === true || value === false,
      rollout: (value) => Number.isFinite(value) && value >= 0 && value <= 100,
    }),
  },
};

const isStateText = (value) =>
  Object(value) !== value && Object.getPrototypeOf(value ?? false) === String.prototype;

const promptFields = {
  system: isStateText,
  user: isStateText,
  temperature: (value) => Number.isFinite(value) && value >= 0 && value <= 2,
  maxTokens: (value) => Number.isInteger(value) && value >= 1 && value <= 100_000,
};

const recordItemEdits = ({ section, target, current }, { key, fields }, changes) => {
  const originals = section.data[key];
  const items = current.data[key];

  requireState(
    Array.isArray(items) && items.length === originals.length,
    `Local editing cannot remove ${key}`,
  );

  for (const [index, original] of originals.entries()) {
    if (index in originals) {
      requireState(
        items[index].id === original.id,
        `Local editing cannot change ${key.slice(0, -1)} IDs`,
      );
      recordFields(
        { section, target: target.data[key][index], original, current: items[index] },
        fields(section),
        changes,
      );
    }
  }
};

const recordSectionEdits = (section, current, target, changes) => {
  requireState(
    current && current.id === section.id && current.kind === section.kind,
    "Local editing cannot replace or reorder sections",
  );

  if (Object.hasOwn(itemEdits, section.kind)) {
    recordItemEdits({ section, target, current }, itemEdits[section.kind], changes);
  }

  if (section.kind === "prompt") {
    recordFields(
      { section, target: target.data, original: section.data, current: current.data },
      promptFields,
      changes,
    );
  }
};

/** Only the explicitly supported local editor fields may differ from the baseline. */
export const editorChanges = (original, current) => {
  requireState(
    original && current && Array.isArray(original.sections) && Array.isArray(current.sections),
    "Invalid working-state sections",
  );
  requireState(!original.editing, "Nested original snapshots are not supported");
  requireState(
    original.sections.length === current.sections.length,
    "Local editing cannot add or remove sections",
  );

  const expected = copy(original);
  const changes = [];

  applyStyleChanges(original, current, expected, changes);

  for (const [index, section] of original.sections.entries()) {
    if (index in original.sections) {
      recordSectionEdits(section, current.sections[index], expected.sections[index], changes);
    }
  }

  requireState(
    equal(expected, withoutRevision(current)),
    "Local editing cannot change sources, evidence, caveats or non-editor fields",
  );

  return changes;
};
