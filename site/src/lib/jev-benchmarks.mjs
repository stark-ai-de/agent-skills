import { inspectRuntimeSources } from "./jev-runtime-evidence.mjs";
import { selectorComparison } from "./jev-selector-comparison.mjs";
import { existsSync, readFileSync } from "node:fs";
import nodePath from "node:path";
import nextSkillEvidence from "../../../skill-evals/jev-capability-advisor/benchmarks/next-skill-2026-09-25.json" with { type: "json" };

export const jevBenchmarks = {
  nextSkillEvidence,
  readmePath: "docs/skills/jev-capability-advisor/benchmarks/README.md",
  methodsPath: "skill-evals/jev-capability-advisor/README.md",
};

export const getJevPromoComparison = function getJevPromoComparison() {
  const cwd = process.cwd();
  const root = existsSync(nodePath.join(cwd, "skill-evals")) ? cwd : nodePath.resolve(cwd, "..");

  // No fallback to a partial campaign, historical timing series, or synthetic fixture.
  /** @type {unknown} */
  const report = JSON.parse(
    readFileSync(
      nodePath.join(
        root,
        "skill-evals/jev-capability-advisor/benchmarks/selector-comparison-2026-09-26.json",
      ),
      "utf-8",
    ),
  );

  const comparison = selectorComparison(report);
  const measured = comparison.sourceReport.provenance.jev_runtime_sha256;
  const revision = comparison.sourceReport.selectors.find((row) => row.arm === "jev")?.revision;

  if (measured === undefined || revision === undefined) {
    throw new Error("Jev runtime evidence: missing verified source metadata");
  }

  return {
    ...comparison,
    runtime: inspectRuntimeSources(measured, undefined, revision),
  };
};
