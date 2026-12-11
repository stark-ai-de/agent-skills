// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { writeReport } from "../scripts/render-report.mjs";
import { runBrowserCases } from "./browser-cdp.mjs";

const checkFile = async ({ navigate, evaluate }, { file, report }, disabled) => {
  await navigate(file);

  const state = await evaluate(`({
    enhanced:document.documentElement.classList.contains('js'),
    toolingClosed:document.querySelector('#report-toolbox')?.open===false,
    toolingInFooter:document.querySelector('footer #export-json')!==null,
    toolingHidden:!document.querySelector('#export-json').checkVisibility(),
    sections:document.querySelectorAll('main [data-section-index]').length,
    overflow:document.documentElement.scrollWidth>innerWidth+1,
    caveats:document.querySelectorAll('header>.caveat').length,
    images:[...document.images].every(i=>i.complete&&i.naturalWidth>0),
    source:JSON.parse(document.getElementById('report-data').textContent),
    markdown:document.getElementById('report-markdown').textContent,
    motionDisabled:document.querySelector('[data-play]')?.disabled??null
  })`);

  assert.equal(state.enhanced, !disabled, report.id);
  assert.equal(state.toolingClosed, true);
  assert.equal(state.toolingInFooter, true);
  assert.equal(state.toolingHidden, true);

  if (!disabled) {
    assert.equal(
      await evaluate(`(() => {
      document.querySelector('#report-toolbox').open = true;
      const visible = document.querySelector('#export-json').checkVisibility();
      document.querySelector('#report-toolbox').open = false;
      return visible;
    })()`),
      true,
    );
  }

  assert.equal(state.overflow, false, report.id);
  assert.equal(state.sections, report.sections.length);
  assert.ok(state.caveats && state.markdown && state.images, report.id);
  assert.deepEqual(state.source, report);

  if (report.id === "r07" && !disabled) {
    assert.equal(state.motionDisabled, true);
  }
};

export const checkOfflineFiles = async ({ directory, reports, page, navigate, evaluate }) => {
  const fixtures = await Promise.all(
    reports.map(async (report) => {
      const destination = path.join(directory, report.id);

      await writeReport(report, destination);

      return { file: pathToFileURL(path.join(destination, `${report.id}.html`)).href, report };
    }),
  );

  await page("Network.emulateNetworkConditions", {
    offline: true,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  });

  await runBrowserCases([false, true], async (disabled) => {
    await page("Emulation.setScriptExecutionDisabled", { value: disabled });
    await runBrowserCases(fixtures, (fixture) =>
      checkFile({ navigate, evaluate }, fixture, disabled),
    );
  });

  return {
    files: fixtures.map(({ file }) => file),
    fileChecks: fixtures.length,
    noScriptChecks: fixtures.length,
  };
};
