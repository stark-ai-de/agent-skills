import fs from "node:fs";
import path from "node:path";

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
