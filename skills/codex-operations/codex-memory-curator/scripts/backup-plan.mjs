import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { fail } from "./backup-cli-support.mjs";
import { isWithin } from "./backup-location.mjs";
import { assertPathSnapshot, openStableRegularFile } from "./backup-path-security.mjs";
import { readStableDescriptor, statIdentity, statVersion } from "./backup-write-verification.mjs";

export const sanitizeSegment = function sanitizeSegment(value) {
  return value.replaceAll(/[^a-zA-Z0-9._-]+/gu, "_").slice(0, 120) || "artifact";
};

export const sha256 = function sha256(content) {
  return crypto.createHash("sha256").update(content).digest("hex");
};

export const toManifestPath = function toManifestPath(value) {
  return value.split(path.sep).join("/");
};

export const buildPlan = function buildPlan(files, destinationFor) {
  const sources = [...new Set(files.map((file) => path.resolve(file)))].toSorted();
  const destinations = new Map();

  return sources.map((source, index) => {
    const destination = path.normalize(destinationFor(source, index));

    if (path.isAbsolute(destination) || !isWithin(".", destination)) {
      fail(`unsafe backup destination for ${source}: ${destination}`);
    }

    const collision = [...destinations].find(
      ([existing]) => isWithin(existing, destination) || isWithin(destination, existing),
    );

    if (collision) {
      const [existing, otherSource] = collision;
      fail(
        `destination collision: ${source} and ${otherSource} map to ${destination} and ${existing}`,
        1,
      );
    }

    destinations.set(destination, source);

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
      return fail(error.message, 1);
    } finally {
      if (opened?.descriptor !== undefined) {
        fs.closeSync(opened.descriptor);
      }
    }
  });
};

export const revalidateSource = function revalidateSource(entry) {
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
