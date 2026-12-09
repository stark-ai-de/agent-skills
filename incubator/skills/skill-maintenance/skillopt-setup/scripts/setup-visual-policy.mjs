import fs from "node:fs";
import path from "node:path";
import { isNoneBullet, section, shouldTrigger } from "./readiness-eval-markdown.mjs";
import { walk } from "./readiness-file-inputs.mjs";

const visualAssertionBullets = function visualAssertionBullets(text) {
  const bullets = [];

  for (const line of text.split(/\r?\n/u)) {
    const match = /^\s*[-*]\s+(?<item>.+)$/u.exec(line);
    const bullet = match?.groups.item.trim();

    if (bullet && !isNoneBullet(bullet)) {
      bullets.push(bullet);
    }
  }

  return bullets;
};

const visualEvalCaseCount = function visualEvalCaseCount(root, skill) {
  const casesDir = path.join(root, "skill-evals", skill, "cases");

  return walk(casesDir, (file) => file.endsWith(".md")).filter((file) => {
    const text = fs.readFileSync(file, "utf-8");

    return (
      shouldTrigger(text) && visualAssertionBullets(section(text, "Visual Assertions")).length > 0
    );
  }).length;
};

export const selectVisualPolicy = function selectVisualPolicy({
  requestedPolicy,
  visualCases,
  mode,
  textOnlyAvailable,
  drawioInstalled,
}) {
  if (requestedPolicy !== "auto") {
    return requestedPolicy;
  }

  if (visualCases > 0 && textOnlyAvailable && (mode === "native-provider" || !drawioInstalled)) {
    return "text-only";
  }

  return "full";
};

export const createVisualPolicy = function createVisualPolicy(root, detectDrawioCli) {
  const effectiveVisualPolicy = function effectiveVisualPolicy(args) {
    if (args.visualEvalPolicy !== "auto") {
      return args.visualEvalPolicy;
    }

    const visualCases = visualEvalCaseCount(root, args.skill);

    const drawioInstalled = visualCases > 0 && args.mode !== "native-provider"
      ? detectDrawioCli().installed
      : false;

    return selectVisualPolicy({
      requestedPolicy: args.visualEvalPolicy,
      visualCases,
      mode: args.mode,
      textOnlyAvailable: true,
      drawioInstalled,
    });
  };

  const trainingSplitDir = function trainingSplitDir(args) {
    return effectiveVisualPolicy(args) === "text-only" ? "data-text-only" : "data";
  };

  return { effectiveVisualPolicy, trainingSplitDir };
};
