import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { assertInside, fromPosix, lstatOrNull, toPosix } from "./projection-paths.mjs";
import { compareTrees } from "./projection-tree-comparison.mjs";

export const withStage = function withStage(root, target, writer) {
  const targetAbsolute = path.join(root, fromPosix(target));
  assertInside(root, targetAbsolute);
  fs.mkdirSync(path.dirname(targetAbsolute), { recursive: true, mode: 0o755 });

  const stage = fs.mkdtempSync(
    path.join(path.dirname(targetAbsolute), `.${path.basename(targetAbsolute)}.stage-`),
  );

  fs.chmodSync(stage, 0o755);

  try {
    writer(stage);
  } catch (error) {
    fs.rmSync(stage, { recursive: true, force: true });
    throw error;
  }

  return { stage, targetAbsolute };
};

export const withTempStage = function withTempStage(prefix, writer) {
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  fs.chmodSync(stage, 0o755);

  try {
    writer(stage);

    return stage;
  } catch (error) {
    fs.rmSync(stage, { recursive: true, force: true });
    throw error;
  }
};

const replaceGeneratedDirectory = function replaceGeneratedDirectory(stage, targetAbsolute) {
  const existing = lstatOrNull(targetAbsolute);

  if (existing?.isSymbolicLink()) {
    throw new Error(
      `generated target must not be a symlink: ${toPosix(path.relative(process.cwd(), targetAbsolute))}`,
    );
  }

  if (existing && !existing.isDirectory()) {
    throw new Error(`generated target must be a directory: ${targetAbsolute}`);
  }

  if (!existing) {
    fs.renameSync(stage, targetAbsolute);

    return;
  }

  const backup = path.join(
    path.dirname(targetAbsolute),
    `.${path.basename(targetAbsolute)}.previous-${crypto.randomUUID()}`,
  );

  fs.renameSync(targetAbsolute, backup);

  try {
    fs.renameSync(stage, targetAbsolute);
  } catch (error) {
    fs.renameSync(backup, targetAbsolute);
    throw error;
  }

  fs.rmSync(backup, { recursive: true, force: true });
};

export const finishStagedProjection = function finishStagedProjection({
  stage,
  targetAbsolute,
  check,
}) {
  if (check) {
    const existing = lstatOrNull(targetAbsolute);
    const drift = existing ? compareTrees(stage, targetAbsolute) : ["projection target is missing"];
    fs.rmSync(stage, { recursive: true, force: true });

    return drift;
  }

  replaceGeneratedDirectory(stage, targetAbsolute);

  return [];
};
