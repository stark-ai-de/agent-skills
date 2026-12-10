import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import nodePath from "node:path";

// Historical default; current presentation supplies its reviewed measurement-series revision.
const measuredRevision = "a4a8512dd8ebb55abb26650e08af38f301cea064";

// Site builds run from site/; direct consistency checks run from the repository root.
// Resolve from cwd, as the other site loaders do, because Astro bundles this module.
const currentRuntimeDirectory = function currentRuntimeDirectory() {
  const cwd = process.cwd();

  const root =
    existsSync(nodePath.join(cwd, "skills")) && existsSync(nodePath.join(cwd, "incubator"))
      ? cwd
      : nodePath.resolve(cwd, "..");

  return nodePath.join(root, "skills/skill-maintenance/jev-capability-advisor/scripts");
};

const runtimeFiles = [
  "decision_cache.py",
  "https_transport.py",
  "index_cache.py",
  "jev_advisor.py",
  "jev_session.py",
  "retrieval.py",
  "routing_metadata.py",
];

/**
 * @param {Record<string, string> | null | undefined} sources - Source hashes from evidence.
 */
const completeRuntimeSources = (sources) =>
  sources !== null &&
  sources !== undefined &&
  Object.keys(sources).length === runtimeFiles.length &&
  runtimeFiles.every((file) => /^[a-f0-9]{64}$/u.test(sources[file] ?? ""));

/** @param {Record<string, string>} measured - Reviewed digests.
 * @param {Record<string, string>} current - Current digests.
 * @param {string} revision - Measured revision.
 */
export const compareRuntimeSources = function compareRuntimeSources(
  measured,
  current,
  revision = measuredRevision,
) {
  if (!/^[a-f0-9]{40}$/u.test(revision)) {
    throw new Error("Jev runtime evidence: invalid source revision");
  }

  for (const sources of [measured, current]) {
    if (!completeRuntimeSources(sources)) {
      throw new Error("Jev runtime evidence: require all seven runtime source hashes");
    }
  }

  const changedFiles = runtimeFiles.filter((file) => current[file] !== measured[file]);
  const matchesCurrentRuntime = changedFiles.length === 0;

  return {
    measuredRevision: revision,
    measuredSourceUrl: `https://github.com/stark-ai-de/agent-skills/tree/${revision}/skills/skill-maintenance/jev-capability-advisor/scripts`,
    matchesCurrentRuntime,
    changedFiles,
    disclosure: matchesCurrentRuntime
      ? "All seven current runtime files match this dated live benchmark’s source snapshot."
      : `These measurements belong to the recorded runtime snapshot. The current runtime differs in ${changedFiles.join(", ")}; it has not been live rebenchmarked. These figures do not qualify the changed runtime.`,
  };
};

/** @param {Record<string, string>} measured - Reviewed source digests. */
export const inspectRuntimeSources = function inspectRuntimeSources(
  measured,
  directory = currentRuntimeDirectory(),
  revision = measuredRevision,
) {
  const current = Object.fromEntries(
    runtimeFiles.map((file) => [
      file,
      createHash("sha256")
        .update(readFileSync(nodePath.join(directory, file)))
        .digest("hex"),
    ]),
  );

  return compareRuntimeSources(measured, current, revision);
};
