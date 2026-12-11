import { canonicalFixturePath, isPrimitiveString } from "./readiness-fixture-paths.mjs";

const addMembership = function addMembership(memberships, value, splitName) {
  if (!memberships.has(value)) {
    memberships.set(value, new Set());
  }

  memberships.get(value).add(splitName);
};

const crossingMemberships = function crossingMemberships(memberships) {
  const values = new Set();

  for (const [value, splitNames] of memberships) {
    if (splitNames.size > 1) {
      values.add(value);
    }
  }

  return values;
};

const crossingFieldValues = function crossingFieldValues(entries, field) {
  const memberships = new Map();

  for (const { item, splitName } of entries) {
    const value = item?.[field];

    if (isPrimitiveString(value) && value.trim()) {
      addMembership(memberships, value, splitName);
    }
  }

  return crossingMemberships(memberships);
};

const crossingFixturePaths = function crossingFixturePaths(entries) {
  const memberships = new Map();

  for (const { item, splitName } of entries) {
    if (!Array.isArray(item?.fixtures)) {
      continue;
    }

    for (const fixture of item.fixtures) {
      const normalized = canonicalFixturePath(fixture);

      if (normalized) {
        addMembership(memberships, normalized, splitName);
      }
    }
  }

  return crossingMemberships(memberships);
};

export const splitCrossings = function splitCrossings(entries) {
  return {
    groups: crossingFieldValues(entries, "split_group"),
    families: crossingFieldValues(entries, "split_family"),
    fixtures: crossingFixturePaths(entries),
  };
};

const splitIdWarnings = function splitIdWarnings(expected, generatedById, prefix) {
  const expectedIds = new Set(expected.map((item) => item.id));

  const issues = {
    duplicates: [...generatedById].flatMap(([id, items]) => (items.length > 1 ? [id] : [])),
    missing: expected.flatMap(({ id }) => (generatedById.has(id) ? [] : [id])),
    unexpected: [...generatedById.keys()].filter((id) => !expectedIds.has(id)),
  };

  const labels = {
    duplicates: "contains duplicate case IDs",
    missing: `is missing current ${prefix === "activation split" ? "negative" : "positive"} cases`,
    unexpected: "contains stale or unexpected cases",
  };

  return Object.entries(issues).flatMap(([kind, ids]) =>
    ids.length ? [`${prefix} ${labels[kind]}: ${ids.slice(0, 5).join(", ")}`] : [],
  );
};

const staleSplitFields = function staleSplitFields(generated, expected, prefix, extra = []) {
  const warnings = [];

  if (generated.case_path !== expected.case_path) {
    warnings.push(`${prefix} case path is stale for ${expected.id}`);
  }

  if (generated.source_hash !== expected.source_hash) {
    warnings.push(`${prefix} source hash is stale for ${expected.id}`);
  }

  if (prefix === "active split") {
    if (
      !expected.fixtures ||
      JSON.stringify(generated.fixtures) !== JSON.stringify(expected.fixtures)
    ) {
      warnings.push(`active split fixtures are stale or invalid for ${expected.id}`);
    }

    if (generated.split_family !== expected.split_family) {
      warnings.push(`active split family is stale for ${expected.id}`);
    }
  }

  const fields = [
    "prompt",
    "skill_name",
    "expected_behavior",
    "deterministic_assertions",
    "visual_assertions",
    "expected_artifacts",
    "rubric_path",
    "tags",
    "should_trigger",
    "workspace_policy",
    ...extra,
  ];

  warnings.push(
    ...fields.flatMap((field) =>
      JSON.stringify(generated[field]) === JSON.stringify(expected[field])
        ? []
        : [`${prefix} ${field} is stale for ${expected.id}`],
    ),
  );

  return warnings;
};

export const inspectSplitItems = function inspectSplitItems(items, expected, prefix) {
  const grouped = Map.groupBy(items, (item) => String(item?.id || ""));

  const warnings = splitIdWarnings(expected, grouped, prefix);
  const activation = prefix === "activation split";

  const { fieldPrefix, extraFields } = activation
    ? { fieldPrefix: "activation", extraFields: ["fixtures", "split_family"] }
    : { fieldPrefix: prefix, extraFields: [] };

  for (const item of expected) {
    const generated = grouped.get(item.id)?.[0];

    if (generated) {
      warnings.push(...staleSplitFields(generated, item, fieldPrefix, extraFields));
    }
  }

  return warnings;
};
