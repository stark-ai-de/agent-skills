// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { runBrowserCases } from "./browser-cdp.mjs";

const checkScreenshots = async ({ page, click, evaluate }) => {
  await page("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await click('.topic-tabs label[for="topic-select-review"]');

  if (process.env.REPORT_TOPIC_COMPARISON_SCREENSHOT) {
    const comparisonScreenshot = await page("Page.captureScreenshot", { format: "png" });
    await writeFile(
      process.env.REPORT_TOPIC_COMPARISON_SCREENSHOT,
      Buffer.from(comparisonScreenshot.data, "base64"),
    );
  }

  await click('.topic-tabs label[for="topic-select-flow"]');
  assert.equal(
    await evaluate(
      `document.querySelector('#topic-page-flow [data-kind="diagram"] img').getBoundingClientRect().width > 0`,
    ),
    true,
  );
  const screenshot = await page("Page.captureScreenshot", { format: "png" });

  if (process.env.REPORT_TOPIC_SCREENSHOT) {
    await writeFile(process.env.REPORT_TOPIC_SCREENSHOT, Buffer.from(screenshot.data, "base64"));
  }
};

const checkSidebar = async ({
  page,
  click,
  evaluate,
  navigate,
  assertPrint,
  manyUrl,
  ungrouped,
}) => {
  await assertPrint(process.env.REPORT_TOPIC_PRINT_PDF);
  await page("Emulation.setDeviceMetricsOverride", {
    width: 320,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await evaluate("document.documentElement.style.fontSize='30px'");
  assert.equal(
    await evaluate("document.documentElement.scrollWidth > innerWidth + 1"),
    false,
    "320px at 200% text size",
  );
  await evaluate("document.documentElement.style.fontSize=''");
  await navigate(manyUrl);
  await evaluate("document.documentElement.style.fontSize='30px'");

  const many = await evaluate(
    `(()=>{const guide=document.querySelector('.topic-guide'),nav=guide.querySelector('.topic-tabs'),main=guide.querySelector('main'),checked=guide.querySelector('.topic-radio:checked'),label=nav.querySelector('label[for="'+checked.id+'"]'),lr=label.getBoundingClientRect(),mr=main.getBoundingClientRect();return {sidebar:guide.dataset.sidebar,labels:[...nav.querySelectorAll('label')].filter(x=>x.getClientRects().length>0).length,overflow:document.documentElement.scrollWidth>innerWidth+1,join:Math.abs(lr.right-mr.left)<=2,border:getComputedStyle(label).borderRightColor,surface:getComputedStyle(main).backgroundColor}})()`,
  );

  assert.equal(many.sidebar, "true");
  assert.equal(many.labels, ungrouped.sections.length);
  assert.equal(many.overflow, false);
  assert.equal(many.join, true);
  assert.equal(many.border, many.surface);

  await runBrowserCases(ungrouped.sections, async (section) => {
    await click(`.topic-tabs label[for="topic-select-${section.id}"]`);

    const joined = await evaluate(
      `(()=>{const nav=document.querySelector('.topic-tabs'),main=document.querySelector('.topic-guide main'),radio=document.querySelector('.topic-radio:checked'),label=nav.querySelector('label[for="'+radio.id+'"]'),a=label.getBoundingClientRect(),b=main.getBoundingClientRect();return Math.abs(a.right-b.left)<=2 && a.top>=b.top-1 && a.bottom<=b.bottom+1 && getComputedStyle(label).borderRightColor===getComputedStyle(main).backgroundColor})()`,
    );

    assert.equal(joined, true, `connected side tab: ${section.id}`);
  });
};

const exportStandalone = async ({ click, evaluate, navigate, directory, url }) => {
  await evaluate("document.documentElement.style.fontSize=''");
  await navigate(url);
  await click('.topic-tabs label[for="topic-select-review"]');
  assert.equal(
    await evaluate("window.visualReportView.isDirty()"),
    false,
    "navigation does not change the report",
  );
  await evaluate(`(() => {
    window.__topicDownloads=[]; window.__topicBlobs=new Map();
    const create=URL.createObjectURL.bind(URL);
    URL.createObjectURL=(blob)=>{const url=create(blob);window.__topicBlobs.set(url,blob);return url};
    HTMLAnchorElement.prototype.click=function(){if(this.download) window.__topicDownloads.push(window.__topicBlobs.get(this.href).text())};
    document.getElementById('export-draft').click();
  })()`);
  const [exported] = await evaluate(`Promise.all(window.__topicDownloads)`);
  assert.ok(exported?.startsWith("<!doctype html>"));
  const exportedPath = path.join(directory, "exported.html");
  await writeFile(exportedPath, exported);

  return exportedPath;
};

const checkStandalone = async ({
  page,
  click,
  evaluate,
  navigate,
  state,
  assertPrint,
  assertOptionCondition,
  directory,
  url,
  report,
}) => {
  const exportedPath = await exportStandalone({ click, evaluate, navigate, directory, url });
  await page("Emulation.setScriptExecutionDisabled", { value: true });
  await navigate(pathToFileURL(exportedPath).href);
  const start = await state();
  assert.deepEqual(start.visible, ["topic-page-start"]);
  assert.equal(start.sliderHidden, true);
  await click('.topic-tabs label[for="topic-select-review"]');
  const review = await state();
  assert.deepEqual(review.visible, ["topic-page-review"]);
  await assertOptionCondition();
  await click('.topic-tabs label[for="topic-select-flow"]');
  await click('#block-flow a[href="#source-fixture"]');
  assert.equal(
    await evaluate("document.querySelector('.source-catalog').open"),
    true,
    "source links reveal their evidence without JavaScript",
  );
  assert.equal(
    await evaluate(`document.querySelectorAll('main [data-section-index]').length`),
    report.sections.length,
  );
  assert.deepEqual(
    await evaluate(`JSON.parse(document.getElementById('report-data').textContent)`),
    report,
  );
  await assertPrint(process.env.REPORT_TOPIC_NOJS_PRINT_PDF);
};

export const checkTopicExports = async (context) => {
  await checkScreenshots(context);
  await checkSidebar(context);
  await checkStandalone(context);
};
