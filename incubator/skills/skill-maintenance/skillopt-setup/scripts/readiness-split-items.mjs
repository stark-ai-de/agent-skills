import {
  canonicalFixturePath,
  isPrimitiveString,
  validSplitFamily,
} from "./readiness-fixture-paths.mjs";

const requiredFields = [
  "id",
  "skill_name",
  "case_path",
  "prompt",
  "expected_behavior",
  "rubric_path",
  "fixtures",
  "split_family",
  "split_group",
  "expected_artifacts",
  "deterministic_assertions",
  "visual_assertions",
  "tags",
  "should_trigger",
  "workspace_policy",
  "source_hash",
];

const workspacePolicies = new Set(["text-only", "isolated-artifact-write"]);
const itemName = /^[a-z0-9][a-z0-9-]{0,127}$/u;
const splitGroup = /^sha256:[0-9a-f]{64}$/u;

export const hasVisualAssertions = function hasVisualAssertions(item) {
  return (
    Array.isArray(item?.visual_assertions) &&
    item.visual_assertions.some((assertion) => String(assertion || "").trim())
  );
};

const validIdentity = function validIdentity(item) {
  if (!isPrimitiveString(item.skill_name) || !itemName.test(item.skill_name)) {
    return false;
  }

  if (!isPrimitiveString(item.id) || !item.id.startsWith(`${item.skill_name}/`)) {
    return false;
  }

  return itemName.test(item.id.slice(item.skill_name.length + 1));
};

const validMembership = function validMembership(item, crossing) {
  return (
    validSplitFamily(item.split_family) &&
    splitGroup.test(item.split_group || "") &&
    !crossing.groups.has(item.split_group) &&
    !crossing.families.has(item.split_family)
  );
};

const validFixtures = function validFixtures(item, crossing) {
  if (!Array.isArray(item.fixtures)) {
    return false;
  }

  return item.fixtures.every((fixture) => {
    const normalized = canonicalFixturePath(fixture);

    return Boolean(normalized) && !crossing.fixtures.has(normalized);
  });
};

const validWorkspace = function validWorkspace(item) {
  return (
    workspacePolicies.has(item.workspace_policy) &&
    (!item.visual_assertions || Array.isArray(item.visual_assertions)) &&
    (item.workspace_policy === "isolated-artifact-write") === hasVisualAssertions(item)
  );
};

export const validSplitItem = function validSplitItem(item, crossing) {
  if (!item || Object.getPrototypeOf(item) !== Object.prototype) {
    return false;
  }

  if (requiredFields.some((field) => !(field in item)) || !validIdentity(item)) {
    return false;
  }

  if (!validMembership(item, crossing) || !validFixtures(item, crossing)) {
    return false;
  }

  return validWorkspace(item);
};
