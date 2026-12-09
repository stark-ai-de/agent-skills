// SPDX-License-Identifier: Apache-2.0
import test from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdtemp, rm, symlink } from "node:fs/promises";
import { createHash } from "node:crypto";
import http from "node:http";
import { once } from "node:events";
import { tmpdir } from "node:os";
import path from "node:path";
import { renderReport, validateReport, extractReport } from "../scripts/render-report.mjs";
import { parseMarkdown } from "../scripts/lib/markdown-input.mjs";
import { starter, templates, profiles } from "../scripts/lib/templates.mjs";
import { CHART_TYPES } from "../scripts/lib/blocks-v2.mjs";
import { renderExtra } from "../scripts/lib/report-html-extra.mjs";
import { publishRevision } from "../scripts/lib/report-store.mjs";
import { serveReport } from "../scripts/lib/preview.mjs";
import { validateSvg } from "../scripts/lib/report-svg-validation.mjs";

const markdown = await readFile(
  new URL("../assets/completion-example.md", import.meta.url),
  "utf-8",
);

const example = () => parseMarkdown(markdown);

const section = (model, id) => model.sections.find((s) => s.id === id);

test("all eight templates and five domain profiles render, without fabricated values", async () => {
  assert.equal(Object.keys(templates).length, 8);
  assert.equal(Object.keys(profiles).length, 5);

  const pairs = Object.keys(templates).flatMap((type) =>
    Object.keys(profiles).map((profile) => ({ type, profile })),
  );

  await Promise.all(
    pairs.map(async ({ type, profile }) => {
      const report = starter({ type, profile });
      const out = await renderReport(report);
      assert.deepEqual(extractReport(out.html), report);
      assert.match(out.html, /Nächster Schritt/u);
      assert.match(out.markdown, /Unbefülltes Startermodell/u);
    }),
  );

  assert.throws(() => starter({ type: "invented" }));
});

test("Markdown and JSON share validation and identical full outputs", async () => {
  const report = example();
  const json = JSON.stringify(report);
  assert.deepEqual(await renderReport(report), await renderReport(JSON.parse(json)));
  const out = await renderReport(report);
  assert.deepEqual(extractReport(out.html), report);
  assert.equal(JSON.parse(out.json).sections.length, 7);
  assert.match(out.markdown, /delta Cache: -180 EUR/u);
  assert.match(out.markdown, /\+~X\?/u);
  assert.match(out.markdown, /Keine zeitgewichtete Verfügbarkeit/u);
  assert.match(out.html, /1 \/ 3 bekannte Stichproben gesund/u);

  const svg = Buffer.from(
    out.html.match(/data:image\/svg\+xml;base64,(?<base64>[^"]+)/u).groups.base64,
    "base64",
  ).toString();

  assert.ok(!svg.includes("@import"));
  assert.ok(!svg.includes("fonts.googleapis"));
  assert.match(svg, /Client/u);
});

test("Markdown cannot silently discard prose, columns, values, directives or MDX", () => {
  for (const [before, after] of [
    ["# Release-Review", "<script>alert(1)</script>\n\n# Release-Review"],
    ["::next[", "::unrecognized["],
    ['type="review"', 'type="review" unexpected="lost"'],
    ["| series | value |", "| series | hidden |"],
    ["| 240 |", "| 240ms |"],
    ["| after | 150 |", "| before | 150 |"],
    ["- Latenz fällt", "Unwrapped prose\n\n- Latenz fällt"],
    ["| fictional | fixture | gleicher Test |", "| unknown | fixture | gleicher Test |"],
  ]) {
    assert.throws(
      () => parseMarkdown(markdown.replace(before, after)),
      /Markdown|invalid|unknown is null/u,
    );
  }

  assert.throws(() => parseMarkdown(`${markdown}\nexport const x = 1`));

  const bold = parseMarkdown(
    markdown.replace("**never present**", "ignored").replace("240 |", "**240** |"),
  );

  assert.equal(section(bold, "latency").data.rows[0].values[0].value, 240);
  assert.equal(section(bold, "latency").data.rows[0].values[0].state, "fictional");
});

test("all chart types include signed, zero and explicit missing data without NaN", async () => {
  const types = CHART_TYPES.filter((type) => type !== "waterfall");

  await Promise.all(
    types.map(async (type) => {
      const report = example();
      const base = section(report, "latency");
      const data = structuredClone(base.data);
      data.type = type;
      data.rows = [
        {
          id: "negative",
          label: "Negative",
          x: 0,
          values: [
            { value: -5, state: "measured", note: "actual", sourceIds: ["fixture"] },
            { value: 0, state: "planned", note: "zero target", sourceIds: ["fixture"] },
          ],
        },
        {
          id: "positive",
          label: "Positive",
          x: 5,
          values: [
            { value: 12, state: "measured", note: "", sourceIds: ["fixture"] },
            { value: null, state: "unknown", note: "gap", sourceIds: [] },
          ],
        },
        {
          id: "later",
          label: "Later",
          x: 12,
          values: [
            { value: 2, state: "measured", note: "", sourceIds: ["fixture"] },
            { value: 4, state: "measured", note: "", sourceIds: ["fixture"] },
          ],
        },
      ];

      if (["line", "scatter"].includes(type)) {
        data.xUnit = "day";
      } else {
        for (const row of data.rows) {
          delete row.x;
        }
      }

      report.sections = [{ ...base, data }];
      const out = await renderReport(report);
      assert.ok(!/NaN|Infinity/u.test(out.html));
      assert.match(out.html, /Unbekannt/u);
      assert.deepEqual(extractReport(out.html), report);
    }),
  );
});

test("schema v2 accepts summary handoffs without nextAction and keeps action states strict", async () => {
  await Promise.all(
    ["information", "completed"].map(async (state) => {
      const report = starter({ id: "v2-reader-status" });
      report.readerStatus = { state };
      delete report.nextAction;
      assert.equal(validateReport(report), report);
      const rendered = await renderReport(report);
      assert.match(rendered.html, new RegExp(`data-reader-state="${state}"`, "u"));
      assert.doesNotMatch(rendered.html, /class="next-action"/u);
    }),
  );

  const report = starter({ id: "v2-reader-status" });

  for (const readerStatus of [
    { state: "action-required" },
    { state: "conditional", condition: "If the check fails." },
  ]) {
    report.readerStatus = readerStatus;
    delete report.nextAction;
    assert.throws(() => validateReport(report), /nextAction/u);
    report.nextAction = "Review the result.";
    assert.equal(validateReport(report), report);
  }

  report.readerStatus = { state: "conditional" };
  assert.throws(() => validateReport(report), /readerStatus.condition/u);
  report.readerStatus = { state: "invented" };
  assert.throws(() => validateReport(report), /readerStatus.state/u);
  report.readerStatus = { state: "information", unsupported: true };
  assert.throws(() => validateReport(report), /Unsupported readerStatus field/u);
});

test("v2 chart and status-history evidence links use escaped source labels and stable targets", () => {
  const report = example();

  for (const source of report.sources) {
    source.label = `Evidence <img src=x onerror="${source.id}">`;
  }

  for (const kind of ["chart", "statusHistory"]) {
    const block = report.sections.find((entry) => entry.kind === kind);
    assert.ok(block, `v2 fixture must include ${kind}`);

    const ids =
      kind === "chart"
        ? block.data.rows.flatMap((row) => row.values.flatMap((value) => value.sourceIds))
        : block.data.samples.flatMap((sample) => sample.sourceIds);

    assert.ok(ids.length, `${kind} fixture must include evidence references`);
    const html = renderExtra(block, report.sources);
    assert.doesNotMatch(html, /<img src=x onerror=/u);

    for (const id of new Set(ids)) {
      const source = report.sources.find((item) => item.id === id);
      assert.ok(source, `${kind} evidence ID remains registered`);
      assert.ok(
        html.includes(
          `href="#source-${id}">Evidence &lt;img src=x onerror=&quot;${id}&quot;&gt;</a>`,
        ),
        `${kind} renders the source label for ${id}`,
      );
      assert.ok(renderExtra(block).includes(`href="#source-${id}">${id}</a>`));
    }
  }
});

test("waterfall validates totals and missing contributions; targets retain overshoots", async () => {
  const report = example();
  const bad = structuredClone(report);
  section(bad, "cost").data.rows.at(-1).values[0].value = 881;
  assert.throws(() => validateReport(bad), /total disagrees/u);
  section(bad, "cost").data.rows.at(-1).values[0].value = null;
  assert.throws(() => validateReport(bad), /waterfall cannot/u);
  const out = await renderReport(report);
  assert.match(out.html, /Ist 600 \/ Ziel 500 MiB/u);
});

const checkPreviewRoutes = async ({ url }, revision) => {
  const requests = [
    { url },
    { url: new URL("current", url) },
    { url: new URL(`revision/${revision}/report.html`, url) },
    { url: new URL("current", url), options: { method: "POST" } },
    { url: new URL("unknown", url) },
  ];

  const [index, pointer, page, unsupported, unknown] = await Promise.all(
    requests.map((preview) => fetch(preview.url, preview.options)),
  );

  assert.equal(index.status, 200);
  assert.match(await index.text(), /Ungesicherten Entwurf verwerfen/u);
  const current = await pointer.json();
  assert.equal(current.revision, revision);
  assert.deepEqual(extractReport(await page.text()), example());
  assert.equal(unsupported.status, 405);
  assert.equal(unknown.status, 404);

  const request = http.get(url, { headers: { Host: "attacker.invalid" } });
  const [response] = await once(request, "response");

  response.resume();
  assert.equal(response.statusCode, 403);
};

test("store refuses symlink destinations; preview serves actual snapshots and limits routes", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "report-preview-test-"));
  let preview;

  try {
    const store = path.join(directory, "store");
    const link = path.join(directory, "link");

    const revision = await publishRevision(example(), store);
    await symlink(store, link);
    await assert.rejects(publishRevision(example(), link), /symlink/u);
    preview = await serveReport(store);
    await checkPreviewRoutes(preview, revision.revision);
  } finally {
    if (preview) {
      await preview.close();
    }

    await rm(directory, { recursive: true, force: true });
  }
});

test("unknown statuses, unordered dates and unsafe diagrams fail; supported families render", async () => {
  const report = example();
  section(report, "observations").data.samples[1].at = "2026-02-30T00:00:00Z";
  assert.throws(() => validateReport(report), /timestamps/u);

  const diagrams = [
    "flowchart LR\n A --> B",
    "sequenceDiagram\n Alice->>Bob: Hello\n Bob-->>Alice: Received",
    "stateDiagram-v2\n [*] --> Active\n Active --> [*]",
    "classDiagram\n Animal <|-- Duck",
    "erDiagram\n CUSTOMER ||--o{ ORDER : places",
  ];

  await Promise.all(
    diagrams.map(async (source) => {
      const r = example();
      r.sections = [section(r, "flow")];
      r.sections[0].data.source = source;
      const rendered = await renderReport(r);

      assert.match(rendered.html, /data:image\/svg\+xml;base64/u);
    }),
  );

  for (const source of [
    'flowchart LR\nclick A "https://example.com"',
    "%%{init:{}}%%\ngraph TD\nA-->B",
    "flowchart LR\nA[<script>x</script>]",
  ]) {
    const r = example();
    section(r, "flow").data.source = source;
    assert.throws(() => validateReport(r));
  }
});

test("reviewed logos preserve bytes and provenance; active SVG and digest mismatch fail", async () => {
  const r = starter();

  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0h10v10H0z"/></svg>';

  const data = {
    label: "Synthetic mark",
    alt: "Synthetic square, not a product logo",
    src: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`,
    sourceUrl: "https://example.org/mark.svg",
    identityUrl: "https://example.org/",
    retrievedAt: "2026-10-20T10:00:00Z",
    reviewed: true,
    sha256: createHash("sha256").update(svg).digest("hex"),
  };

  r.sections = [
    {
      id: "logo",
      title: "Synthetic asset fixture",
      kind: "logo",
      caveats: [],
      sourceIds: [],
      data,
    },
  ];
  const rendered = await renderReport(r);
  assert.deepEqual(extractReport(rendered.html), r);
  data.sha256 = "0".repeat(64);
  assert.throws(() => validateReport(r), /checksum/u);
  assert.throws(() => validateSvg('<svg><image href="https://example.org/a"/></svg>'));
  assert.throws(() => validateSvg('<svg><animate attributeName="href"/></svg>'));
  assert.doesNotThrow(() =>
    validateSvg(
      '<svg xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g"/></defs><rect fill="url(#g)"/></svg>',
    ),
  );
  assert.throws(() =>
    validateSvg('<svg xmlns="http://www.w3.org/2000/svg" xmlns:x="urn:svg"><x:script/></svg>'),
  );
  assert.throws(() =>
    validateSvg(String.raw`<svg><rect style="fill:u\72l(https://example.org/a)"/></svg>`),
  );
  assert.throws(() => validateSvg('<!DOCTYPE svg [<!ENTITY x "y">]><svg/>'));
});
