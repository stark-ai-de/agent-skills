// Local, explicit filesystem writes. SPDX-License-Identifier: Apache-2.0
import { readFile, rename, rm, realpath } from "node:fs/promises";
import path from "node:path";
import { randomUUID, createHash } from "node:crypto";
import { acquireStoreLock } from "./store-lock.mjs";

import {
  preparePublication,
  writePendingRevision,
  publishCurrentPointer,
} from "./report-store-publication.mjs";

import { root, readJson, put, regular } from "./report-store-files.mjs";

const revisionPattern = /^\d{13}-[a-f0-9-]{36}$/u;

const validRevision = (v) => {
  if (!revisionPattern.test(v)) {
    throw new TypeError("Invalid revision");
  }

  return v;
};

export const currentRevision = async function currentRevision(directory) {
  const base = await root(directory);

  try {
    const current = await readJson(path.join(base, "current.json"));
    validRevision(current.revision);

    if (Object.getPrototypeOf(current.reportId ?? false) !== String.prototype) {
      throw new TypeError("Invalid current pointer");
    }

    return current;
  } catch (error) {
    if (error.code === "ENOENT") {
      return null;
    }

    throw error;
  }
};

const revisionMetadata = async function revisionMetadata(directory, revision) {
  const base = await root(directory);
  const dir = path.join(base, "revisions", validRevision(revision));

  if ((await realpath(dir)) !== dir) {
    throw new Error("Revision symlink refused");
  }

  const manifest = await readJson(path.join(dir, "revision.json"));

  if (manifest.revision !== revision || !manifest.files) {
    throw new Error("Invalid revision manifest");
  }

  if (manifest.parent !== null) {
    validRevision(manifest.parent);
  }

  return { dir, manifest };
};

const readRevisionFormat = async function readRevisionFormat(dir, ext, expectedHash) {
  const file = path.join(dir, `report.${ext}`);

  await regular(file);

  const content = await readFile(file, "utf-8");

  if (createHash("sha256").update(content).digest("hex") !== expectedHash) {
    throw new Error(`Revision ${ext} checksum mismatch`);
  }

  return content;
};

export const readRevision = async function readRevision(directory, revision) {
  const { dir, manifest } = await revisionMetadata(directory, revision);
  const html = await readRevisionFormat(dir, "html", manifest.files.html);
  const md = await readRevisionFormat(dir, "md", manifest.files.md);
  const json = await readRevisionFormat(dir, "json", manifest.files.json);

  return { manifest, html, md, json };
};

const collectHistory = async function collectHistory(directory, revision, result, seen) {
  if (!revision) {
    return result;
  }

  if (seen.has(revision)) {
    throw new Error("Cyclic revision history");
  }

  seen.add(revision);
  const { manifest } = await revisionMetadata(directory, revision);

  result.push(manifest);

  return collectHistory(directory, manifest.parent, result, seen);
};

export const history = async function history(directory, { head } = {}) {
  const current = head === undefined ? await currentRevision(directory) : null;

  const revision = head === undefined ? current?.revision : head;

  return collectHistory(directory, revision, [], new Set());
};

export const publishRevision = async function publishRevision(
  report,
  directory,
  { expected = null, renderReport, validateReport },
) {
  validateReport(report);

  if (expected !== null) {
    validRevision(expected);
  }

  const base = await root(directory, true);
  const lock = path.join(base, ".writer-lock");

  await acquireStoreLock(lock);

  let temporary;

  try {
    const { output, revisions } = await preparePublication(base, lock, {
      expected,
      report,
      readCurrent: currentRevision,
      renderReport,
      put,
    });

    const revision = `${Date.now()}-${randomUUID()}`;

    temporary = path.join(revisions, `.pending-${randomUUID()}`);

    const manifest = await writePendingRevision(
      temporary,
      output,
      {
        revision,
        parent: expected,
        reportId: report.id,
      },
      put,
    );

    await rename(temporary, path.join(revisions, revision));
    temporary = undefined;
    // A failure here leaves only an unreferenced complete revision; current stays valid.
    await publishCurrentPointer({ base, lock, revision, reportId: report.id }, put);

    return manifest;
  } finally {
    if (temporary) {
      await rm(temporary, { recursive: true, force: true });
    }

    await rm(lock, { recursive: true, force: true });
  }
};
