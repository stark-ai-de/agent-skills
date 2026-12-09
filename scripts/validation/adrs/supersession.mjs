const verifySuccessors = function verifySuccessors(id, short, records, addError) {
  for (const successorRef of short.supersededBy) {
    const successorId = successorRef.slice(4);
    const successor = records.get(successorId)?.variants.get("short");

    if (!successor) {
      addError(`ADR-${id}: unknown successor ${successorRef}`);
    } else if (!successor.supersedes.includes(`ADR-${id}`)) {
      addError(`ADR-${id}: ${successorRef} does not reciprocally declare Supersedes`);
    }
  }
};

const verifyPredecessors = function verifyPredecessors(id, short, records, addError) {
  for (const predecessorRef of short.supersedes) {
    const predecessorId = predecessorRef.slice(4);
    const predecessor = records.get(predecessorId)?.variants.get("short");

    if (!predecessor) {
      addError(`ADR-${id}: unknown predecessor ${predecessorRef}`);
    } else if (!predecessor.supersededBy.includes(`ADR-${id}`)) {
      addError(`ADR-${id}: ${predecessorRef} does not reciprocally declare Superseded by`);
    }
  }
};

const verifyRelations = function verifyRelations(records, addError) {
  for (const record of records.values()) {
    const short = record.variants.get("short");

    if (!short) {
      continue;
    }

    verifySuccessors(record.id, short, records, addError);
    verifyPredecessors(record.id, short, records, addError);

    if (
      short.supersedes.length > 0 &&
      !new Set(["Accepted", "Superseded", "Deprecated"]).has(short.metadata.Status)
    ) {
      addError(`ADR-${record.id}: a superseding ADR cannot be ${short.metadata.Status}`);
    }
  }
};

const verifyCycles = function verifyCycles(records, addError) {
  const visiting = new Set();
  const visited = new Set();

  const visit = function visit(id) {
    if (visiting.has(id)) {
      addError(`docs/adrs: supersession cycle includes ADR-${id}`);

      return;
    }

    if (visited.has(id)) {
      return;
    }

    visiting.add(id);
    const short = records.get(id)?.variants.get("short");

    for (const successor of short?.supersededBy ?? []) {
      visit(successor.slice(4));
    }

    visiting.delete(id);
    visited.add(id);
  };

  for (const id of records.keys()) {
    visit(id);
  }
};

export const validateSupersession = function validateSupersession(records, addError) {
  verifyRelations(records, addError);
  verifyCycles(records, addError);
};
