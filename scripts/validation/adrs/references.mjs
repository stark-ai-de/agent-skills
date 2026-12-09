const parseReferences = function parseReferences(value, field, addError) {
  if (value === "None") {
    return [];
  }

  if (!/^ADR-\d{4}(?:, ADR-\d{4})*$/u.test(value)) {
    addError(`${field} must be None or sorted comma-separated ADR-NNNN values`);

    return [];
  }

  const refs = value.split(", ");

  if (new Set(refs).size !== refs.length) {
    addError(`${field} contains duplicate ADR IDs`);
  }

  const sorted = refs.toSorted();

  if (refs.join(", ") !== sorted.join(", ")) {
    addError(`${field} must be sorted`);
  }

  return refs;
};

export const validateAdrReferences = function validateAdrReferences(metadata, id, addError) {
  const supersedes = parseReferences(metadata.Supersedes ?? "", "Supersedes", addError);
  const supersededBy = parseReferences(metadata["Superseded by"] ?? "", "Superseded by", addError);

  if (supersedes.includes(`ADR-${id}`) || supersededBy.includes(`ADR-${id}`)) {
    addError(`an ADR cannot supersede itself`);
  }

  const superseded = metadata.Status === "Superseded";

  if (superseded !== supersededBy.length > 0) {
    addError(
      superseded
        ? "Status Superseded requires Superseded by"
        : "only Status Superseded may declare Superseded by",
    );
  }

  return { supersedes, supersededBy };
};
