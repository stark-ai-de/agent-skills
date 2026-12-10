import { createHash } from "node:crypto";
import path from "node:path";

import { runtimeInventoryErrors } from "./skill-runtime-inventory.mjs";
import { runtimeTree, writeRuntimeTree } from "./skill-runtime-tree.mjs";

const runtimeGroups = [
  {
    source: "skills/claude-operations/claude-memory-curator/scripts/lib/shared/common",
    destinations: [
      "skills/codex-operations/codex-memory-curator/scripts/generated/shared/common",
      "skills/cursor-operations/cursor-memory-curator/scripts/generated/shared/common",
    ],
  },
  {
    source: "skills/claude-operations/claude-memory-curator/scripts/lib/shared/context",
    destinations: [
      "skills/cursor-operations/cursor-memory-curator/scripts/generated/shared/context",
    ],
  },
  {
    source: "skills/engineering-workflows/drawio-diagrams/scripts/lib/shared",
    destinations: ["skills/engineering-workflows/animated-readme-logo/scripts/generated/png"],
  },
];

const expectedRuntime = (root, source) => {
  const files = runtimeTree(path.join(root, source), root);

  if (files.size === 0) {
    throw new Error(`Canonical runtime source is empty or missing: ${source}`);
  }

  const provenance = {
    source,
    files: [...files].map(([file, bytes]) => ({
      file,
      sha256: createHash("sha256").update(bytes).digest("hex"),
    })),
  };

  files.set("provenance.json", Buffer.from(`${JSON.stringify(provenance, null, 2)}\n`));

  return files;
};

const runtimeDrift = (destination, expected, actual) => {
  const errors = [];

  for (const [file, bytes] of expected) {
    if (!actual.get(file)?.equals(bytes)) {
      errors.push(`${destination}/${file}: generated runtime differs from its canonical source`);
    }
  }

  for (const file of actual.keys()) {
    if (!expected.has(file)) {
      errors.push(`${destination}/${file}: unexpected generated runtime file`);
    }
  }

  return errors;
};

export const syncSkillRuntimes = (root, { check = false } = {}) => {
  const projections = runtimeGroups.map(({ source, destinations }) => ({
    source,
    destinations,
    expected: expectedRuntime(root, source),
    outputs: destinations.map((destination) => ({
      destination,
      directory: path.join(root, destination),
      actual: runtimeTree(path.join(root, destination), root),
    })),
  }));

  const inventoryErrors = runtimeInventoryErrors(root, projections);

  if (inventoryErrors.length > 0) {
    throw new Error(`Shared runtime inventory is invalid:\n${inventoryErrors.join("\n")}`);
  }

  const errors = [];

  for (const { expected, outputs } of projections) {
    for (const { destination, directory, actual } of outputs) {
      if (check) {
        errors.push(...runtimeDrift(destination, expected, actual));
      } else {
        writeRuntimeTree(directory, expected, actual);
      }
    }
  }

  return errors;
};
