// SPDX-License-Identifier: Apache-2.0
import test from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdtemp, rm, writeFile, symlink, readdir, lstat, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { validateReport, extractReport } from "../scripts/render-report.mjs";
import { parseMarkdown } from "../scripts/lib/markdown-input.mjs";
import {
  publishRevision,
  currentRevision,
  readRevision,
  history,
} from "../scripts/lib/report-store.mjs";
import { exampleReport } from "../assets/report-recipes.mjs";
import { workingReport } from "../scripts/lib/report-state.mjs";

const markdown = await readFile(
  new URL("../assets/completion-example.md", import.meta.url),
  "utf-8",
);

const example = () => parseMarkdown(markdown);

const section = (model, id) => model.sections.find((s) => s.id === id);

const checkEditedSnapshot = async (directory) => {
  const editedOriginal = exampleReport("r18");
  const draft = structuredClone(editedOriginal);
  draft.sections[0].data.cards[0].column = "Erledigt";
  const edited = workingReport(editedOriginal, draft);
  const editedStore = path.join(directory, "edited-store");
  const editedRevision = await publishRevision(edited, editedStore);
  const editedPayload = await readRevision(editedStore, editedRevision.revision);
  assert.deepEqual(JSON.parse(editedPayload.json).editing.original, editedOriginal);
  assert.deepEqual(extractReport(editedPayload.html), JSON.parse(editedPayload.json));
};

const checkConcurrentWrites = async ({ directory, first, old, writes }) => {
  assert.equal(writes.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(writes.filter((r) => r.status === "rejected").length, 1);
  assert.deepEqual(await readRevision(directory, first.revision), old);
  const entries = await history(directory);
  assert.equal(entries.length, 2);
};

test("managed snapshots reject stale writers and preserve complete revision history", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "report-store-test-"));

  try {
    const report = example();
    const first = await publishRevision(report, directory);

    const old = await readRevision(directory, first.revision);
    report.takeaway = "Updated";

    const writes = await Promise.allSettled([
      publishRevision(report, directory, { expected: first.revision }),
      publishRevision(report, directory, { expected: first.revision }),
    ]);

    await checkConcurrentWrites({ directory, first, old, writes });
    await assert.rejects(
      publishRevision(report, directory, { expected: first.revision }),
      /Stale/u,
    );
    await assert.rejects(publishRevision(report, directory), /Stale/u);
    await assert.rejects(readRevision(directory, "../current.json"), /Invalid revision/u);
    const current = await currentRevision(directory);
    const payload = await readRevision(directory, current.revision);
    assert.deepEqual(extractReport(payload.html), JSON.parse(payload.json));
    await checkEditedSnapshot(directory);
    await writeFile(path.join(directory, "revisions", current.revision, "report.md"), "tampered");
    await assert.rejects(readRevision(directory, current.revision), /checksum/u);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

const checkInvalidAncestors = async (directory) => {
  const missingTarget = path.join(directory, "not-created");
  const dangling = path.join(directory, "dangling");
  await symlink(missingTarget, dangling);
  await assert.rejects(
    publishRevision(example(), path.join(dangling, "new-store")),
    /symlink ancestors/u,
  );
  const danglingInfo = await lstat(dangling);
  assert.equal(danglingInfo.isSymbolicLink(), true);
  await assert.rejects(lstat(missingTarget), { code: "ENOENT" });

  const notDirectory = path.join(directory, "regular-file");
  await writeFile(notDirectory, "keep file");
  await assert.rejects(
    publishRevision(example(), path.join(notDirectory, "new-store")),
    /symlink ancestors/u,
  );
  assert.equal(await readFile(notDirectory, "utf-8"), "keep file");
};

test("store creation rejects symlink and non-directory ancestors before writing", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "report-store-ancestors-"));

  try {
    const target = path.join(directory, "target");
    await mkdir(target);
    const sentinel = path.join(target, "sentinel.txt");
    await writeFile(sentinel, "unchanged target bytes");
    const before = { names: await readdir(target), bytes: await readFile(sentinel) };

    const link = path.join(directory, "link");
    await symlink(target, link);
    await assert.rejects(
      publishRevision(example(), path.join(link, "new-store", "nested")),
      /symlink ancestors/u,
    );
    assert.deepEqual({ names: await readdir(target), bytes: await readFile(sentinel) }, before);

    await checkInvalidAncestors(directory);

    const nestedStore = path.join(directory, "real", "nested", "store");
    const revision = await publishRevision(example(), nestedStore);
    const current = await currentRevision(nestedStore);
    assert.equal(current.revision, revision.revision);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("numeric overflow and nonempty creation targets fail without data loss", async () => {
  const report = example();
  const d = section(report, "latency").data;

  d.rows[0].values[0].value = Number.MAX_VALUE;
  d.rows[0].values[1].value = -Number.MAX_VALUE;
  assert.throws(() => validateReport(report), /scale span/u);
  const directory = await mkdtemp(path.join(tmpdir(), "report-nonempty-"));

  try {
    await writeFile(path.join(directory, "existing.txt"), "preserve");
    await assert.rejects(publishRevision(example(), directory), /empty report store/u);
    assert.equal(await readFile(path.join(directory, "existing.txt"), "utf-8"), "preserve");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
