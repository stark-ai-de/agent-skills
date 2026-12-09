import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fail as reportFailure } from "./backup-cli-support.mjs";
import { isWithin } from "./backup-storage-boundary.mjs";

const readPlanEntry = function readPlanEntry(
  source,
  destination,
  {
    openStableRegularFile,
    readStableDescriptor,
    assertPathSnapshot,
    statIdentity,
    statVersion,
    toManifestPath,
    sha256,
    fail,
  },
) {
  let opened;

  try {
    opened = openStableRegularFile(source, "source");
    const content = readStableDescriptor(opened, "source");
    assertPathSnapshot(source, opened.pathSnapshot, "source");
    const descriptorStat = fs.fstatSync(opened.descriptor, { bigint: true });

    return {
      content,
      destination: toManifestPath(path.join("files", destination)),
      sha256: sha256(content),
      size: content.length,
      source,
      sourceObservation: {
        identity: statIdentity(descriptorStat),
        pathSnapshot: opened.pathSnapshot,
        version: statVersion(descriptorStat),
      },
    };
  } catch (error) {
    fail(error.message, 1);
  } finally {
    if (opened?.descriptor !== undefined) {
      fs.closeSync(opened.descriptor);
    }
  }
};

export const buildPlan = function buildPlan(files, destinationFor, context) {
  const { isWithin: within, fail: failPlan } = context;
  const sources = [...new Set(files.map((file) => path.resolve(file)))].toSorted();
  const destinations = new Map();

  return sources.map((source, index) => {
    const destination = path.normalize(destinationFor(source, index));

    if (!destination || path.isAbsolute(destination) || !within(".", destination)) {
      failPlan(`unsafe backup destination for ${source}: ${destination}`);
    }

    for (const [existing, otherSource] of destinations) {
      if (within(existing, destination) || within(destination, existing)) {
        failPlan(
          `destination collision: ${source} and ${otherSource} map to ${destination} and ${existing}`,
          1,
        );
      }
    }

    destinations.set(destination, source);

    return readPlanEntry(source, destination, context);
  });
};

export const revalidateSource = function revalidateSource(
  entry,
  {
    openStableRegularFile,
    readStableDescriptor,
    assertPathSnapshot,
    statIdentity,
    statVersion,
    sha256,
  },
) {
  let opened;

  try {
    opened = openStableRegularFile(entry.source, "source revalidation");
    const content = readStableDescriptor(opened, "source revalidation");
    assertPathSnapshot(entry.source, entry.sourceObservation.pathSnapshot, "source revalidation");
    const descriptorStat = fs.fstatSync(opened.descriptor, { bigint: true });

    if (
      statIdentity(descriptorStat) !== entry.sourceObservation.identity ||
      statVersion(descriptorStat) !== entry.sourceObservation.version ||
      content.length !== entry.size ||
      sha256(content) !== entry.sha256
    ) {
      throw new Error(`source changed after immutable snapshot: ${entry.source}`);
    }
  } finally {
    if (opened?.descriptor !== undefined) {
      fs.closeSync(opened.descriptor);
    }
  }
};

export const revalidatePlanSources = function revalidatePlanSources(plan, sourceChecks) {
  for (const entry of plan) {
    revalidateSource(entry, sourceChecks);
  }
};

const sanitizeSegment = function sanitizeSegment(value) {
  return value.replaceAll(/[^a-zA-Z0-9._-]+/gu, "_").slice(0, 120) || "artifact";
};

export const sha256 = function sha256(content) {
  return crypto.createHash("sha256").update(content).digest("hex");
};

export const backupDestination = function backupDestination(
  file,
  index,
  { exactMode, repo, claudeHome, memoryDir },
) {
  if (exactMode) {
    return path.join(
      "exact-includes",
      `${String(index + 1).padStart(3, "0")}-${sanitizeSegment(path.basename(file))}`,
    );
  }

  if (isWithin(repo, file)) {
    return path.relative(repo, file);
  }

  if (isWithin(claudeHome, file)) {
    return path.join("user-claude-home", path.relative(claudeHome, file));
  }

  if (memoryDir && isWithin(memoryDir, file)) {
    return path.join("auto-memory", path.relative(memoryDir, file));
  }

  reportFailure(`discovered Claude context escaped its configured roots: ${file}`, 1);
};
