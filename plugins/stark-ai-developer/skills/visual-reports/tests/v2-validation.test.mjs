// SPDX-License-Identifier: Apache-2.0
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { renderReport, validateReport } from "../scripts/render-report.mjs";
import { parseMarkdown } from "../scripts/lib/markdown-input.mjs";

const markdown = await readFile(
  new URL("../assets/completion-example.md", import.meta.url),
  "utf-8",
);

const example = () => parseMarkdown(markdown);

const section = (model, id) => model.sections.find((s) => s.id === id);

test("line gaps break paths; irregular x positions use actual numeric scale", async () => {
  const report = example();
  const s = section(report, "latency");

  s.data = {
    ...s.data,
    type: "line",
    xUnit: "h",
    series: [{ id: "a", label: "Observed" }],
    rows: [0, 1, 10].map((x, i) => ({
      id: `r-${i}`,
      label: `t${x}`,
      x,
      values: [
        {
          value: i === 1 ? null : 4,
          state: i === 1 ? "unknown" : "measured",
          note: "",
          sourceIds: [],
        },
      ],
    })),
  };
  report.sections = [s];

  const out = await renderReport(report);
  const [svg] = out.html.match(/<svg class="data-chart"[\s\S]*?<\/svg>/u);

  assert.equal((svg.match(/<line /gu) ?? []).length, 1, "only zero baseline, no bridging gap");
  assert.match(svg, /cx="65"/u);
  assert.match(svg, /cx="695"/u);
  s.data.rows[2].x = 0;
  assert.throws(() => validateReport(report), /line x must increase/u);
});
