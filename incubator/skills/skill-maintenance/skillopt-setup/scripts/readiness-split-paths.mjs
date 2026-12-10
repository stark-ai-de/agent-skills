import path from "node:path";
import { readJsonArray, splitCountsInDir } from "./readiness-split-counts.mjs";

export const generatedSplitCounts = function generatedSplitCounts(root, skillName) {
  if (!skillName) {
    return {
      train: 0,
      val: 0,
      test: 0,
      positive: 0,
      positive_with_visual_assertions: 0,
      activation_negative: 0,
      path: null,
      exists: false,
      configured: false,
      configured_path: null,
    };
  }

  const workDir = path.join(root, ".agents/skillopt-work", skillName);
  const split = splitCountsInDir(root, path.join(workDir, "data"));

  return {
    ...split,
    configured: false,
    configured_path: null,
    activation_negative: readJsonArray(path.join(workDir, "activation/negative-cases.json")).length,
  };
};

export const generatedSplitCountsFromConfig = function generatedSplitCountsFromConfig(
  root,
  skillName,
  configInfo,
) {
  const configured = String(configInfo?.values?.split_dir || "").trim();

  if (!configured || configured.includes("<")) {
    return generatedSplitCounts(root, skillName);
  }

  const absolute = path.isAbsolute(configured) ? configured : path.resolve(root, configured);
  const split = splitCountsInDir(root, absolute);

  return {
    ...split,
    configured: true,
    configured_path: configured,
    missing_configured_split: !split.exists,
    activation_negative: skillName
      ? readJsonArray(
          path.join(root, ".agents/skillopt-work", skillName, "activation/negative-cases.json"),
        ).length
      : 0,
  };
};

export const activeSplitDir = function activeSplitDir(root, skillName, configInfo) {
  const configured = String(configInfo?.values?.split_dir || "").trim();

  if (configured && !configured.includes("<")) {
    return path.isAbsolute(configured) ? configured : path.resolve(root, configured);
  }

  return path.join(root, ".agents/skillopt-work", skillName, "data");
};
