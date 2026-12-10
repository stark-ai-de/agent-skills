import { sha256 } from "./readiness-adapter-manifest.mjs";

const findRoot = function findRoot(parent, id) {
  let current = id;

  while (parent.get(current) !== current) {
    current = parent.get(current);
  }

  let cursor = id;

  while (parent.get(cursor) !== current) {
    const next = parent.get(cursor);

    parent.set(cursor, current);
    cursor = next;
  }

  return current;
};

const union = function union(parent, left, right) {
  const leftRoot = findRoot(parent, left);
  const rightRoot = findRoot(parent, right);

  if (leftRoot !== rightRoot) {
    const [first, second] = [leftRoot, rightRoot].toSorted();

    parent.set(second, first);
  }
};

const relationsFor = function relationsFor(item, normalizeFixture) {
  const relations = new Set();

  if (!item.split_family.startsWith("case:") && !item.split_family.startsWith("fixture:")) {
    relations.add(`family:${item.split_family}`);
  }

  for (const fixture of item.fixtures) {
    const identity = normalizeFixture(fixture);

    if (identity) {
      relations.add(`fixture:${identity}`);
    }
  }

  return relations;
};

const addRelation = function addRelation(parent, ownerByRelation, item, relation) {
  const owner = ownerByRelation.get(relation);

  if (owner) {
    union(parent, item.id, owner);
  } else {
    ownerByRelation.set(relation, item.id);
  }
};

const membersFor = function membersFor(items, parent) {
  const membersByRoot = new Map();

  for (const item of items) {
    const component = findRoot(parent, item.id);

    if (!membersByRoot.has(component)) {
      membersByRoot.set(component, []);
    }

    membersByRoot.get(component).push(item);
  }

  return membersByRoot.values();
};

export const assignSplitGroups = function assignSplitGroups(items, normalizeFixture) {
  const parent = new Map(items.map((item) => [item.id, item.id]));
  const ownerByRelation = new Map();

  for (const item of items) {
    for (const relation of relationsFor(item, normalizeFixture)) {
      addRelation(parent, ownerByRelation, item, relation);
    }
  }

  for (const members of membersFor(items, parent)) {
    const ids = members.map((item) => item.id).toSorted();
    const splitGroup = `sha256:${sha256(ids.join("\n"))}`;

    for (const item of members) {
      item.split_group = splitGroup;
    }
  }
};

const splitGroupKey = function splitGroupKey(item) {
  return item.split_group || item.split_family || item.id;
};

export const groupItems = function groupItems(items) {
  const groups = new Map();

  for (const item of items) {
    const key = splitGroupKey(item);

    if (!groups.has(key)) {
      groups.set(key, []);
    }

    groups.get(key).push(item);
  }

  return [...groups.values()];
};
