import path from "node:path";

const fields = [
  "registryFile",
  "roots",
  "include",
  "exclude",
  "maxItems",
  "maxSeconds",
  "approval",
];

const within = (value, max) => Number.isInteger(value) && value > 0 && value <= max;

const bounded = (items, matches) =>
  Array.isArray(items) && items.length > 0 && items.every(matches);

const isString = (value) => {
  try {
    // The intrinsic checks the string brand without calling user-provided conversion methods.
    return String.prototype.valueOf.call(value) === value;
  } catch {
    return false;
  }
};

const relative = (pattern) =>
  isString(pattern) && !path.isAbsolute(pattern) && !pattern.split("/").includes("..");

// The policy loader supplies its input validators so this module stays independent of state.
export const validateCodeGrant = (policy, { object, string, requireThat }) => {
  const grant = object(policy.codeRecords, fields);

  requireThat(
    policy.scope === "collection" &&
      policy.kinds.includes("code-record") &&
      policy.listIds.length > 0,
    "code_policy",
    "Code records require a collection grant and private destination lists.",
  );
  string(grant.approval);
  requireThat(
    path.isAbsolute(grant.registryFile) &&
      bounded(grant.roots, (root) => isString(root) && path.isAbsolute(root)),
    "code_policy",
    "Use explicit registry and source roots.",
  );
  requireThat(
    bounded(grant.include, relative) && bounded(grant.exclude, relative),
    "code_policy",
    "Code scope requires bounded relative include and exclude patterns.",
  );
  requireThat(
    within(grant.maxItems, 20) && within(grant.maxSeconds, 600),
    "code_policy",
    "Code batches require explicit item and time bounds.",
  );
};
