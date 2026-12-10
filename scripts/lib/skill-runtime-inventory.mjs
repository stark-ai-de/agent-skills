import path from "node:path";

import duplication from "@servrox/code-quality/jscpd" with { type: "json" };

import { sourceIgnores, sourceRoots } from "../quality/scope.mjs";
import { walkFiles } from "./source-walk.mjs";

const matchesAny = (file, patterns) =>
  patterns.some((pattern) => path.posix.matchesGlob(file, pattern));

const isSkillScript = (file) => /^skills\/[^/]+\/[^/]+\/scripts(?:\/|$)/u.test(file);

const isJavaScriptModule = (file) => /\.(?:[cm]?[jt]s|[jt]sx)$/u.test(file);

// Node's duplicate scanner does not select hidden components through its wildcard
// pattern. Bun's matchesGlob accepts them, so enforce this boundary explicitly.
const matchesSourcePattern = (file) =>
  !file.split("/").some((part) => part.startsWith(".")) &&
  path.posix.matchesGlob(file, duplication.pattern);

const canonicalCoverageErrors = (projections) => {
  const errors = [];

  for (const { source, expected } of projections) {
    for (const file of expected.keys()) {
      const owner = `${source}/${file}`;

      if (!isJavaScriptModule(owner)) {
        continue;
      }

      const selected = sourceRoots.some(
        (directory) => owner === directory || owner.startsWith(`${directory}/`),
      );

      if (
        !selected ||
        !matchesSourcePattern(owner) ||
        matchesAny(owner, [...duplication.ignore, ...sourceIgnores])
      ) {
        errors.push(`${owner}: canonical runtime is outside the maintained duplicate scan`);
      }
    }
  }

  return errors;
};

const excludedSkillScripts = (root, errors) => {
  const relativePath = (file) => path.relative(root, file).split(path.sep).join("/");

  return walkFiles(
    path.join(root, "skills"),
    (file) => {
      const relative = relativePath(file);

      return (
        isSkillScript(relative) &&
        !relative.split("/").includes("node_modules") &&
        isJavaScriptModule(relative) &&
        (!matchesSourcePattern(relative) || matchesAny(relative, duplication.ignore))
      );
    },
    {
      onSymlink(file) {
        const relative = relativePath(file);
        const skillAncestor = /^skills\/[a-z0-9-]+(?:\/[a-z0-9-]+)?$/u.test(relative);

        if (
          (isSkillScript(relative) || skillAncestor) &&
          !relative.split("/").includes("node_modules")
        ) {
          errors.push(`${relative}: skill runtime inventory does not permit links`);
        }
      },
    },
  ).map(relativePath);
};

export const runtimeInventoryErrors = (root, projections) => {
  const errors = canonicalCoverageErrors(projections);
  const destinations = projections.flatMap(({ destinations: paths }) => paths);

  for (const destination of destinations) {
    const owners = destinations.filter(
      (candidate) => destination === candidate || destination.startsWith(`${candidate}/`),
    );

    if (owners.length !== 1) {
      errors.push(`${destination}: runtime projection destinations overlap`);
    }
  }

  for (const relative of excludedSkillScripts(root, errors)) {
    const owners = destinations.filter((destination) => relative.startsWith(`${destination}/`));

    if (owners.length !== 1) {
      errors.push(`${relative}: excluded skill runtime has no unique canonical projection`);
    }
  }

  return errors;
};
