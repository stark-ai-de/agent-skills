// Explicit temporary fixture writes only. SPDX-License-Identifier: Apache-2.0
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { performance } from "node:perf_hooks";
import { parseMarkdown } from "./lib/markdown-input.mjs";
import { renderReport, validateReport } from "./render-report.mjs";
import { publishRevision } from "./lib/report-store.mjs";

const p95 = (values) =>
  Number(values.toSorted((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1].toFixed(2));

const repeatSequentially = async (count, sample) => {
  let pending = Promise.resolve();

  for (let index = 0; index < count; index += 1) {
    pending = pending.then(sample);
  }

  await pending;
};

const here = import.meta.dirname;
const example = path.join(here, "../assets/completion-example.md");
const directory = await mkdtemp(path.join(tmpdir(), "report-benchmark-"));

try {
  const coldStart = performance.now();
  execFileSync(process.execPath, [
    path.join(here, "render-report.mjs"),
    "--input",
    example,
    "--output",
    path.join(directory, "cold"),
  ]);
  const coldMs = performance.now() - coldStart;

  const report = parseMarkdown(await readFile(example, "utf-8"), validateReport);
  const render = [];
  const update = [];

  await repeatSequentially(5, () => renderReport(report));

  const store = path.join(directory, "store");
  let current = await publishRevision(report, store, { renderReport, validateReport });

  await repeatSequentially(50, async () => {
    const renderStart = performance.now();

    await renderReport(report);
    render.push(performance.now() - renderStart);

    const updateStart = performance.now();

    current = await publishRevision(report, store, {
      expected: current.revision,
      renderReport,
      validateReport,
    });
    update.push(performance.now() - updateStart);
  });

  const result = {
    fixture: "completion-example.md (7 mixed sections, automatic diagram layout)",
    samples: 50,
    coldProcessMs: Number(coldMs.toFixed(2)),
    warmRenderP95Ms: p95(render),
    warmUpdateP95Ms: p95(update),
    excludedUnmeasured: ["model generation", "research", "initial asset retrieval"],
    runtime: process.version,
    platform: process.platform,
  };

  console.log(JSON.stringify(result, null, 2));

  if (result.warmRenderP95Ms >= 1000 || result.warmUpdateP95Ms >= 1000) {
    process.exitCode = 1;
  }
} finally {
  await rm(directory, { recursive: true, force: true });
}
