import { createHash } from "node:crypto";
import { mkdir, readdir, realpath, rename } from "node:fs/promises";
import path from "node:path";
import { renderReport } from "../render-report.mjs";

export const acquireWriterLock = async function acquireWriterLock(lock) {
  try {
    await mkdir(lock, { mode: 0o700 });
  } catch (error) {
    if (error.code === "EEXIST") {
      throw new Error(
        `Report store is locked: ${lock}. Inspect the owning process before manual recovery; lock is never stolen.`,
        { cause: error },
      );
    }

    throw error;
  }
};

const describeRevision = (revision) => revision ?? "empty store";

export const checkPublicationHead = async function checkPublicationHead(
  base,
  current,
  { expected, reportId },
) {
  if (!current) {
    const entries = await readdir(base);

    if (entries.some((name) => name !== ".writer-lock")) {
      throw new Error(
        "Create requires an empty report store; inspect existing contents before recovery",
      );
    }
  }

  const actual = current?.revision ?? null;

  if (actual !== expected) {
    throw new Error(
      `Stale update: expected ${describeRevision(expected)}, current ${describeRevision(actual)}`,
    );
  }

  if (current && current.reportId !== reportId) {
    throw new Error("Report id cannot change within a store");
  }
};

const prepareRevisionDirectory = async function prepareRevisionDirectory(base) {
  const revisions = path.join(base, "revisions");

  await mkdir(revisions, { recursive: true, mode: 0o700 });

  if ((await realpath(revisions)) !== revisions) {
    throw new Error("Revisions symlink refused");
  }

  return revisions;
};

export const preparePublication = async function preparePublication(
  base,
  lock,
  { expected, report, readCurrent, put },
) {
  await put(
    path.join(lock, "owner.json"),
    JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }),
  );
  await checkPublicationHead(base, await readCurrent(base), { expected, reportId: report.id });

  const output = await renderReport(report);
  const revisions = await prepareRevisionDirectory(base);

  return { output, revisions };
};

export const writePendingRevision = async function writePendingRevision(
  temporary,
  output,
  details,
  put,
) {
  await mkdir(temporary, { mode: 0o700 });

  const manifest = { ...details, createdAt: new Date().toISOString(), files: {} };

  const writeFormat = async (extension, content) => {
    manifest.files[extension] = createHash("sha256").update(content).digest("hex");
    await put(path.join(temporary, `report.${extension}`), content);
  };

  await writeFormat("html", output.html);
  await writeFormat("md", output.markdown);
  await writeFormat("json", output.json);
  await put(path.join(temporary, "revision.json"), `${JSON.stringify(manifest, null, 2)}\n`);

  return manifest;
};

export const publishCurrentPointer = async function publishCurrentPointer(
  { base, lock, revision, reportId },
  put,
) {
  const pointer = path.join(lock, "current.next");

  await put(pointer, `${JSON.stringify({ revision, reportId })}\n`);
  await rename(pointer, path.join(base, "current.json"));
};
