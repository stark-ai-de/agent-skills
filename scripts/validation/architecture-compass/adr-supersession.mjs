const namespaces = {
  public: {
    idKind: "AC-ADR",
    label: "Public ADR",
    pattern: /^AC-ADR-\d{3}(?:, AC-ADR-\d{3})*$/u,
  },
  internal: {
    idKind: "AC-INTERNAL",
    label: "Internal ADR",
    pattern: /^AC-INTERNAL-\d{3}(?:, AC-INTERNAL-\d{3})*$/u,
  },
};

const parseRelation = (record, field, namespace, fail) => {
  const value = record.metadata.get(field);

  if (value === "none") {
    return [];
  }

  if (!namespace.pattern.test(value ?? "")) {
    fail(
      `${record.rel}: ${field} must be "none" or a comma-space-separated ${namespace.idKind} ID list`,
    );

    return [];
  }

  return value.split(", ");
};

const validateStatus = ({ id, record, supersedes, supersededBy }, fail) => {
  const status = record.metadata.get("Status");

  if (supersedes.includes(id) || supersededBy.includes(id)) {
    fail(`${record.rel}: ${id} cannot supersede itself`);
  }

  if (status === "Superseded" && supersededBy.length === 0) {
    fail(`${record.rel}: Status Superseded requires Superseded by`);
  }

  if (status !== "Superseded" && supersededBy.length > 0) {
    fail(`${record.rel}: only Status Superseded may declare Superseded by`);
  }
};

const checkReciprocal = ({ records, id, rel, targets, field, reverseField, namespace }, fail) => {
  for (const targetId of targets) {
    const target = records.get(targetId);

    if (!target) {
      fail(`${rel}: ${field} references missing ${targetId}`);
      continue;
    }

    const reverse = parseRelation(target, reverseField, namespace, fail);

    if (!reverse.includes(id)) {
      fail(`${rel}: ${targetId} must reciprocally list ${id} in ${reverseField}`);
    }
  }
};

const validateGraph = (edges, label, fail) => {
  const states = new Map();
  const trail = [];

  const visit = (id) => {
    const state = states.get(id);

    if (state === "visited") {
      return;
    }

    if (state === "visiting") {
      const cycleStart = trail.indexOf(id);

      const cycle = [...trail.slice(cycleStart), id];

      fail(`${label} supersession cycle detected: ${cycle.join(" -> ")}`);

      return;
    }

    states.set(id, "visiting");
    trail.push(id);

    for (const targetId of edges.get(id) ?? []) {
      if (edges.has(targetId)) {
        visit(targetId);
      }
    }

    trail.pop();
    states.set(id, "visited");
  };

  for (const id of edges.keys()) {
    visit(id);
  }
};

export const validateSupersession = (records, kind, fail) => {
  const namespace = namespaces[kind];
  const edges = new Map();

  for (const [id, record] of records) {
    const supersedes = parseRelation(record, "Supersedes", namespace, fail);
    const supersededBy = parseRelation(record, "Superseded by", namespace, fail);
    const relation = { records, id, rel: record.rel, namespace };

    edges.set(id, supersedes);
    validateStatus({ id, record, supersedes, supersededBy }, fail);
    checkReciprocal(
      { ...relation, targets: supersedes, field: "Supersedes", reverseField: "Superseded by" },
      fail,
    );
    checkReciprocal(
      { ...relation, targets: supersededBy, field: "Superseded by", reverseField: "Supersedes" },
      fail,
    );
  }

  validateGraph(edges, namespace.label, fail);
};
