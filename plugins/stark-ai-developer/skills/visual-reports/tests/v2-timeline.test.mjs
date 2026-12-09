// SPDX-License-Identifier: Apache-2.0
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { renderReport, validateReport, extractReport } from "../scripts/render-report.mjs";
import { parseMarkdown } from "../scripts/lib/markdown-input.mjs";

const markdown = await readFile(
  new URL("../assets/completion-example.md", import.meta.url),
  "utf-8",
);

const example = () => parseMarkdown(markdown);

const section = (model, id) => model.sections.find((s) => s.id === id);

const timelineData = () => ({
  tasks: [
    {
      id: "test",
      label: "Test",
      owner: "Nicht angegeben",
      start: "2026-10-20T08:00:00Z",
      end: "2026-10-20T08:20:00Z",
      progress: null,
    },
    {
      id: "review",
      label: "Review",
      owner: "Nicht angegeben",
      start: "2026-10-20T08:10:00.000Z",
      end: "2026-10-20T08:30:00Z",
      progress: null,
    },
    {
      id: "finish",
      label: "Abnahme",
      owner: "Nicht angegeben",
      start: "2026-10-20T08:30:00Z",
      end: "2026-10-20T08:30:00.000Z",
      progress: null,
    },
  ],
  dependencies: [],
});

test("intraday overlap preserves UTC precision, unknown progress and milestone identity", async () => {
  const report = example();
  const s = section(report, "schedule");

  s.data = timelineData();
  report.sections = [s];
  const out = await renderReport(report);
  assert.deepEqual(extractReport(out.html), report);

  const bars = [
    ...out.html.matchAll(
      /class="timeline-bar" style="left:(?<left>[\d.]+)%;width:(?<width>[\d.]+)%/gu,
    ),
  ].map(({ groups }) => [Number(groups.left), Number(groups.width)]);

  assert.equal(bars.length, 3);
  assert.ok(Math.abs(bars[0][1] - 200 / 3) < 0.00001);
  assert.ok(Math.abs(bars[1][0] - 100 / 3) < 0.00001);
  assert.ok(Math.abs(bars[1][1] - 200 / 3) < 0.00001);
  assert.deepEqual(bars[2], [100, 0]);
  assert.match(out.html, /Meilenstein/u);
  assert.match(out.markdown, /Fortschritt unbekannt/u);
  assert.match(out.markdown, /2026-10-20T08:10:00\.000Z -> 2026-10-20T08:30:00Z/u);

  for (const invalid of [
    "2026-10-20T08:10:00",
    "2026-10-20T10:10:00+02:00",
    "2026-02-30T08:10:00Z",
    "2026-10-20",
  ]) {
    const bad = structuredClone(report);
    bad.sections[0].data.tasks[1].start = invalid;
    assert.throws(() => validateReport(bad), /UTC timestamp|mix calendar dates/u);
  }
});

test("Markdown timeline retains intraday boundaries and explicit unknown progress", async () => {
  const input = `::::report{id="overlap" type="status" profile="operations"}
# UTC overlap
::takeaway[Two observations overlap.]
::next[Review the result.]
:::timeline{id="periods" title="Exact periods"}
| id | label | owner | start | end | progress | dependsOn |
| --- | --- | --- | --- | --- | --- | --- |
| test | Test | Unknown | 2026-10-20T08:00:00Z | 2026-10-20T08:20:00Z | null | |
| review | Review | Unknown | 2026-10-20T08:10:00Z | 2026-10-20T08:30:00Z | null | |
:::
::::`;

  const model = parseMarkdown(input);
  const out = await renderReport(model);

  assert.equal(model.sections[0].data.tasks[1].start, "2026-10-20T08:10:00Z");
  assert.equal(model.sections[0].data.tasks[0].progress, null);
  assert.deepEqual(extractReport(out.html), model);
});
