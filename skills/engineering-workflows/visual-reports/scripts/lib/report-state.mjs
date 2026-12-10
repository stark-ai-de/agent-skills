// Shared, pure working-state contract. SPDX-License-Identifier: Apache-2.0
// Used by the Node renderer and embedded verbatim (without exports) in its runtime.
import { copy, equal, requireState, withoutRevision } from "./report-state-values.mjs";
import { editorChanges } from "./report-state-edits.mjs";

export const originalReport = function originalReport(report) {
  return copy(report.editing ? report.editing.original : report);
};

export const validateRevision = function validateRevision(report) {
  if (report.editing === undefined) {
    return report;
  }

  const e = report.editing;
  requireState(
    e &&
      e.version === 1 &&
      e.kind === "user-edit" &&
      Array.isArray(e.changes) &&
      e.changes.length > 0,
    "Invalid editing metadata",
  );
  requireState(
    equal(Object.keys(e).toSorted(), ["changes", "kind", "original", "version"]),
    "Unsupported editing metadata fields",
  );
  const expected = editorChanges(e.original, report);
  requireState(
    equal(e.changes, expected),
    "Editing change list does not match original and current state",
  );

  return report;
};

/** Changes are a diff against one immutable baseline, not a fabricated verification. */
export const workingReport = function workingReport(source, draft) {
  validateRevision(source);
  const original = originalReport(source);
  const current = withoutRevision(draft);
  const changes = editorChanges(original, current);

  if (!changes.length) {
    return original;
  }

  current.editing = { version: 1, kind: "user-edit", original, changes };

  return current;
};

export const editNotice = function editNotice(report, sectionId) {
  const changes = (report.editing?.changes ?? []).filter(
    (change) => sectionId === undefined || change.sectionId === sectionId,
  );

  if (!changes.length) {
    return "";
  }

  return `Nutzerbearbeitung: ${changes.length} Feldänderung(en)${sectionId ? ` (${changes.map((c) => `${c.targetId}.${c.field}`).join(", ")})` : ""}. Original-Snapshot getrennt erhalten. Originalbelege bestätigen diese Änderungen nicht; keine neue Quellenprüfung.`;
};
