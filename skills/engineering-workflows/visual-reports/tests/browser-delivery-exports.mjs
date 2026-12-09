// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { runBrowserCases } from "./browser-cdp.mjs";

const checkTextExports = ({ currentJson, originalJson, currentMarkdown }) => {
  assert.equal(
    currentJson.sections.find((section) => section.kind === "prompt").data.user,
    "Exported mixed working state",
  );
  assert.deepEqual(currentJson.editing.original, originalJson);
  assert.match(currentMarkdown, /Datenfluss/u);
  assert.match(currentMarkdown, /Exported mixed working state/u);

  const typedFence = currentMarkdown.match(
    /^(?<fence>`{3,})json\n(?<contents>[\s\S]*?)\n\k<fence>$/mu,
  );

  assert.ok(typedFence, "current Markdown export carries a complete typed JSON snapshot");
  assert.deepEqual(JSON.parse(typedFence.groups.contents), {
    current: currentJson,
    original: originalJson,
  });
};

const collectExport = async ({ navigate, evaluate, captureDownloads, mixedFile }) => {
  await navigate(mixedFile);
  await captureDownloads();
  await evaluate(
    `(() => { const e=document.querySelector('[data-prompt-field="user"]');e.value='Exported mixed working state';e.dispatchEvent(new Event('input',{bubbles:true})); })()`,
  );

  const mixedWorking = await evaluate(
    "JSON.parse(document.getElementById('report-data').textContent)",
  );

  assert.equal(
    mixedWorking.sections.some((section) => section.kind === "diagram"),
    true,
    "v2 text diagram fixture",
  );
  await evaluate(`(() => {
    const evidence=document.createElement('details');
    evidence.id='delivery-evidence'; evidence.open=true;
    evidence.innerHTML='<summary>Expanded report evidence</summary><p>Evidence stays expanded.</p>';
    document.querySelector('main').append(evidence);
    document.querySelector('#report-toolbox').open=true;
  })()`);

  await runBrowserCases(["export-json", "export-md", "export-draft", "export-original"], (button) =>
    evaluate(`document.getElementById('${button}').click()`),
  );

  const exports = await evaluate(
    "Promise.all(window.__pendingDownloads).then(()=>window.__downloads)",
  );

  const currentJson = JSON.parse(
    exports.find((item) => item.name.endsWith(".json") && !item.name.endsWith(".original.json"))
      .text,
  );

  const currentMarkdown = exports.find((item) => item.name.endsWith(".md")).text;
  const currentHtml = exports.find((item) => item.name.endsWith(".html")).text;

  const originalJson = JSON.parse(
    exports.find((item) => item.name.endsWith(".original.json")).text,
  );

  assert.equal(
    await evaluate("document.querySelector('#report-toolbox').open"),
    true,
    "export must leave live tooling state unchanged",
  );
  checkTextExports({ currentJson, originalJson, currentMarkdown });

  return { currentJson, originalJson, currentHtml };
};

const checkDownloadedHtml = async (evaluate, { currentJson, originalJson, currentHtml }) => {
  const downloadedLedgers = await evaluate(`(() => {
    const html=${JSON.stringify(currentHtml)};
    const parsed=new DOMParser().parseFromString(html,'text/html');
    return {data:JSON.parse(parsed.getElementById('report-data').textContent),original:JSON.parse(parsed.getElementById('report-original').textContent),markdown:parsed.getElementById('report-markdown').textContent,toolboxClosed:parsed.querySelector('#report-toolbox').open===false,evidenceOpen:parsed.querySelector('#delivery-evidence').open};
  })()`);

  assert.deepEqual(downloadedLedgers.data, currentJson);
  assert.deepEqual(downloadedLedgers.original, originalJson);
  assert.match(downloadedLedgers.markdown, /Datenfluss/u);
  assert.equal(downloadedLedgers.toolboxClosed, true);
  assert.equal(downloadedLedgers.evidenceOpen, true);
};

const checkReopenedLedgers = async (evaluate, currentJson, originalJson) => {
  assert.deepEqual(
    await evaluate("JSON.parse(document.getElementById('report-data').textContent)"),
    currentJson,
  );
  assert.deepEqual(
    await evaluate("JSON.parse(document.getElementById('report-original').textContent)"),
    originalJson,
  );
  assert.equal(
    await evaluate("document.getElementById('report-markdown').textContent.includes('Datenfluss')"),
    true,
  );
};

const checkReopenedExport = async (
  { directory, navigate, evaluate, page },
  { currentJson, originalJson, currentHtml },
) => {
  const reopenedPath = path.join(directory, "current-export.html");
  await writeFile(reopenedPath, currentHtml);
  const reopenedUrl = pathToFileURL(reopenedPath).href;
  await navigate(reopenedUrl);
  assert.equal(await evaluate("document.querySelector('#report-toolbox').open"), false);
  assert.equal(await evaluate("document.querySelector('#delivery-evidence').open"), true);
  await checkReopenedLedgers(evaluate, currentJson, originalJson);
  await page("Emulation.setScriptExecutionDisabled", { value: true });
  await navigate(reopenedUrl);
  await checkReopenedLedgers(evaluate, currentJson, originalJson);
  await page("Emulation.setScriptExecutionDisabled", { value: false });
};

export const checkMixedExport = async (context) => {
  const exported = await collectExport(context);

  await checkDownloadedHtml(context.evaluate, exported);
  await checkReopenedExport(context, exported);
};
