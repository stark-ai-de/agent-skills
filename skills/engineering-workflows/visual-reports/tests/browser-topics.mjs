// Opt-in checks against a caller-owned, isolated Chromium CDP endpoint.
// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { renderReport } from "../scripts/render-report.mjs";
import { exampleReport } from "../assets/report-recipes.mjs";

import { checkResponsiveTopics } from "./browser-topics-responsive.mjs";
import {
  createClick,
  createLayoutWait,
  createPress,
  createState,
  readTopicReport,
} from "./browser-topics-controls.mjs";
import { checkTopicExports } from "./browser-topics-exports.mjs";
import { connectBrowser, runBrowserCases, waitForBrowserCondition } from "./browser-cdp.mjs";

const endpoint = new URL(process.argv[2] ?? "invalid:");

assert.ok(endpoint.protocol === "ws:" && ["127.0.0.1", "localhost"].includes(endpoint.hostname));

const report = await readTopicReport();

const comparison = exampleReport("r01");
const comparisonSection = comparison.sections.find((section) => section.kind === "comparison");
const optionCondition = 'Requires an "annual" contract & approval';

comparisonSection.data.options[0].note = optionCondition;

const sortable = exampleReport("r05").sections.find((section) => section.kind === "table");

sortable.data.rows = [
  { id: "charlie", cells: { name: "Charlie", value: 10, state: "Beta" } },
  { id: "alpha", cells: { name: "Alpha", value: 2, state: "Gamma" } },
  { id: "bravo", cells: { name: "Bravo", value: 1, state: "Alpha" } },
];

report.sections.push(comparisonSection, sortable);

report.sources.push(...comparison.sources);

report.topics = [
  { id: "start", title: "Ergebnis", shortTitle: "Start", sectionIds: ["summary"] },
  { id: "metrics", title: "Messwerte", shortTitle: "Werte", sectionIds: ["latency", "capacity"] },
  { id: "cost", title: "Kosten", sectionIds: ["cost"] },
  { id: "flow", title: "Datenfluss", shortTitle: "Ablauf", sectionIds: ["flow", "schedule"] },
  { id: "review", title: "Prüfung", sectionIds: ["observations", "compare", "tokens"] },
];

const rendered = await renderReport(report);
const directory = await mkdtemp(path.join(tmpdir(), "visual-report-topics-"));
const reportPath = path.join(directory, "report.html");

await writeFile(reportPath, rendered.html);

const url = pathToFileURL(reportPath).href;
const ungrouped = structuredClone(report);

delete ungrouped.topics;

const manyPath = path.join(directory, "many-topics.html");

const manyReport = await renderReport(ungrouped);

await writeFile(manyPath, manyReport.html);

const manyUrl = pathToFileURL(manyPath).href;
const { send, requests, errors, close } = await connectBrowser(new WebSocket(endpoint), 12_000);

let session;
let target;

try {
  target = await send("Target.createTarget", { url: "about:blank" });
  ({ sessionId: session } = await send("Target.attachToTarget", {
    targetId: target.targetId,
    flatten: true,
  }));
  const page = (method, params = {}) => send(method, params, session);

  const evaluate = async (expression) => {
    const result = await page("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });

    if (result.exceptionDetails) {
      throw new Error(JSON.stringify(result.exceptionDetails));
    }

    return result.result.value;
  };

  const navigate = async function navigate(href) {
    const result = await page("Page.navigate", { url: href });
    assert.ok(!result.errorText, result.errorText);

    await waitForBrowserCondition(
      () =>
        evaluate(`document.readyState === 'complete' && location.href === ${JSON.stringify(href)}`),
      "Report load timeout",
    );
  };

  const click = createClick(page, evaluate);
  const press = createPress(page);
  const state = createState(evaluate);

  const assertSelected = async (id, message) => {
    const current = await state();

    assert.equal(current.checked, id, message);
  };

  const settleLayout = createLayoutWait(evaluate);

  const assertSectionLink = async function assertSectionLink() {
    await waitForBrowserCondition(async () => {
      const current = await state();

      return current.checked === "metrics";
    }, "Metrics topic did not become active");
    await settleLayout();

    const anchor = await evaluate(
      `(()=>{const el=document.getElementById('block-capacity'),rect=el.getBoundingClientRect(),margin=parseFloat(getComputedStyle(el).scrollMarginTop)||0,max=Math.max(0,document.scrollingElement.scrollHeight-innerHeight);return {height:rect.height,actual:scrollY,expected:Math.min(max,Math.max(0,scrollY+rect.top-margin))}})()`,
    );

    assert.ok(anchor.height > 0, "deep-linked section is visible");
    assert.ok(
      Math.abs(anchor.actual - anchor.expected) <= 3,
      `deep-linked section reaches its anchor: ${JSON.stringify(anchor)}`,
    );
  };

  const assertPrint = async function assertPrint(pdfPath) {
    const wasOpen = await evaluate("document.querySelector('.source-catalog').open");
    await evaluate("document.querySelector('.source-catalog').open=false");
    await page("Emulation.setEmulatedMedia", { media: "print" });

    try {
      const printed = await evaluate(
        `(()=>({panels:[...document.querySelectorAll('.topic-panel')].filter(x=>getComputedStyle(x).display!=='none').length,catalogOpen:document.querySelector('.source-catalog').open,sources:[...document.querySelectorAll('.source-catalog .source-list li')].map(x=>x.checkVisibility({contentVisibilityAuto:true})),toolbox:document.getElementById('report-toolbox').checkVisibility()}))()`,
      );

      assert.equal(printed.panels, 5, "print includes every topic");
      assert.equal(printed.catalogOpen, false, "print does not require opening the source catalog");
      assert.ok(
        printed.sources.length > 0 && printed.sources.every(Boolean),
        "print includes sources",
      );
      assert.equal(printed.toolbox, false, "print excludes report tooling");

      if (pdfPath) {
        // This marker exists only in the catalog, so PDF text extraction cannot
        // accidentally match the source labels repeated in section links.
        await evaluate(
          `(()=>{const marker=document.createElement('span');marker.id='print-source-marker';marker.textContent=' PRINTSOURCECHECKONESEVENEIGHT';document.getElementById('source-fixture').append(marker)})()`,
        );
        const pdf = await page("Page.printToPDF", { printBackground: true });
        await writeFile(pdfPath, Buffer.from(pdf.data, "base64"));
      }
    } finally {
      await evaluate(
        `document.getElementById('print-source-marker')?.remove();document.querySelector('.source-catalog').open=${JSON.stringify(wasOpen)}`,
      );
      await page("Emulation.setEmulatedMedia", { media: "screen" });
    }
  };

  await page("Page.enable");
  await page("Runtime.enable");
  await page("Network.enable");
  await page("Network.emulateNetworkConditions", {
    offline: true,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  });
  await page("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await navigate(url);

  await runBrowserCases(report.topics.entries(), async ([i, topic]) => {
    await click(`.topic-tabs label[for="topic-select-${topic.id}"]`);
    const actual = await state();
    assert.deepEqual(actual.visible, [`topic-page-${topic.id}`]);
    assert.equal(actual.checked, topic.id);
    assert.equal(actual.slider, String(i + 1));
    assert.deepEqual(actual.position, [`${i + 1} / 5`]);

    if (i) {
      assert.equal(actual.hash, `#topic-page-${topic.id}`);
    }

    assert.equal(actual.sliderHidden, false);
  });

  await click('.topic-tabs label[for="topic-select-start"]');
  await page("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 480,
    deviceScaleFactor: 1,
    mobile: false,
  });
  assert.equal(
    await evaluate(
      `document.querySelector('.topic-controls [data-topic-step="0"][aria-disabled="true"]')?.checkVisibility()`,
    ),
    true,
  );
  await click('.topic-controls label[data-topic-step="0"]');
  await assertSelected("metrics");

  const guideTop = await evaluate(
    "document.querySelector('.topic-guide').getBoundingClientRect().top",
  );

  assert.ok(Math.abs(guideTop) <= 2, `next topic starts at the top: ${guideTop}`);
  await click('.topic-controls label[data-topic-step="1"][for="topic-select-start"]');
  await assertSelected("start");
  await evaluate(`document.querySelector('.topic-controls label[data-topic-step="0"]').focus()`);
  await press("Enter", 13);
  await assertSelected("metrics");
  await evaluate(`document.querySelector('#topic-select-start').focus()`);
  await press("ArrowRight", 39);
  await assertSelected("metrics");
  await evaluate(`document.querySelector('.topic-slider').focus()`);
  await press("End", 35);
  await assertSelected("review");
  assert.equal(
    await evaluate(
      `document.querySelector('.topic-controls [data-topic-step="4"][aria-disabled="true"]')?.checkVisibility()`,
    ),
    true,
  );
  await evaluate("scrollTo(0,0)");
  await evaluate(`location.hash='#block-capacity'`);
  await assertSectionLink();
  const captured = await evaluate(`window.visualReportView.capture()`);
  await click('.topic-tabs label[for="topic-select-review"]');
  await evaluate(`window.visualReportView.restore(${JSON.stringify(captured)})`);
  await settleLayout();
  await assertSelected("metrics", "managed preview restores selected topic");

  const assertOptionCondition = async function assertOptionCondition() {
    const labels = await evaluate(
      `[...document.querySelectorAll('#block-compare td[data-option="a"]')].map(cell=>({label:cell.dataset.label,content:getComputedStyle(cell,'::before').content,display:getComputedStyle(cell,'::before').display}))`,
    );

    assert.equal(labels.length, comparisonSection.data.criteria.length);

    for (const label of labels) {
      assert.ok(label.label.includes(optionCondition));
      assert.ok(label.content.includes("annual"), "condition is rendered in the responsive label");
      assert.equal(label.display, "block");
    }
  };

  await checkResponsiveTopics({ page, click, press, evaluate, assertOptionCondition });

  await checkTopicExports({
    page,
    click,
    evaluate,
    navigate,
    state,
    assertPrint,
    assertOptionCondition,
    directory,
    url,
    manyUrl,
    report,
    ungrouped,
  });
  await page("Emulation.setScriptExecutionDisabled", { value: false });
  await page("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 480,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await navigate(`${url}#block-capacity`);
  await assertSectionLink();
  assert.equal(errors.length, 0, errors.join("\n"));
  assert.equal(
    requests.filter((requestUrl) => /^https?:/u.test(requestUrl)).length,
    0,
    "standalone topic report is offline",
  );
  console.log(
    JSON.stringify({
      topics: 5,
      tabsAndArrows: "pass",
      sliderAndKeyboard: "pass",
      deepLinkAndRestore: "pass",
      deepLinkScrollAndReload: "pass",
      responsive: [700, 650, 390, 320],
      mobileSortPointerAndKeyboard: "pass",
      mobileOptionConditions: "pass",
      noJsAndOffline: "pass",
      printAndData: "pass",
      printClosedSourcesWithAndWithoutJs: "pass",
      browserExceptions: 0,
    }),
  );
} finally {
  if (target) {
    await send("Target.closeTarget", { targetId: target.targetId }).catch(() => undefined);
  }

  close();
  await rm(directory, { recursive: true, force: true });
}
