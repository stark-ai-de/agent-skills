// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { runBrowserCases } from "./browser-cdp.mjs";

const editorChanges = {
  r18: "const e=document.querySelector('[data-card-index] select');e.selectedIndex=(e.selectedIndex+1)%e.options.length;e.dispatchEvent(new Event('change',{bubbles:true}));",
  r19: "const e=document.querySelector('[data-enabled]');e.click();",
  r20: "const e=document.querySelector('[data-prompt-field=system]');e.value='Local test draft';e.dispatchEvent(new Event('input',{bubbles:true}));",
};

const checkEditedLedger = async ({ navigate, evaluate, fileFor }) => {
  await runBrowserCases(Object.keys(editorChanges), async (rid) => {
    await navigate(fileFor(rid));

    const original = await evaluate(
      "JSON.parse(document.getElementById('report-original').textContent)",
    );

    await evaluate(editorChanges[rid]);
    assert.equal(await evaluate("window.visualReportView.isDirty()"), true, rid);

    const current = await evaluate(
      "JSON.parse(document.getElementById('report-data').textContent)",
    );

    assert.deepEqual(
      await evaluate("JSON.parse(document.getElementById('report-original').textContent)"),
      original,
      "original snapshot remains immutable",
    );
    assert.deepEqual(current.editing.original, original, "editing provenance stays on original");
    assert.ok(
      current.editing.changes.every((entry) => entry.state === "user-edited"),
      rid,
    );
    assert.notDeepEqual(current, original, "current ledger materializes working state");
  });
};

const checkInvalidNumbers = async ({ navigate, evaluate, captureDownloads }, r20File) => {
  await runBrowserCases(["temperature", "maxTokens"], async (field) => {
    await navigate(r20File);
    await captureDownloads();
    await evaluate(
      `(() => { const e=document.querySelector('[data-prompt-field="${field}"]');e.value='';e.dispatchEvent(new Event('input',{bubbles:true})); })()`,
    );
    assert.equal(
      await evaluate("window.visualReportView.isDirty()"),
      true,
      `${field} invalid draft is protected`,
    );

    await evaluate(
      `for (const button of ['export-json', 'export-md', 'export-draft']) document.getElementById(button).click()`,
    );

    assert.equal(await evaluate("window.__downloads.length"), 0, `${field} blocks current exports`);
    assert.match(
      await evaluate("document.getElementById('report-status').textContent"),
      /Export blockiert/u,
    );
    await evaluate("document.getElementById('export-original').click()");
    await evaluate("Promise.all(window.__pendingDownloads)");
    assert.equal(
      await evaluate("window.__downloads.length"),
      1,
      "original remains available for recovery",
    );
    assert.match(await evaluate("window.__downloads[0].name"), /original\.json$/u);
  });
};

const checkExplicitZero = async ({ navigate, evaluate, captureDownloads }, r20File) => {
  await navigate(r20File);
  await captureDownloads();
  await evaluate(
    `(() => { const e=document.querySelector('[data-prompt-field="temperature"]');e.value='0';e.dispatchEvent(new Event('input',{bubbles:true})); })()`,
  );
  await evaluate("document.getElementById('export-json').click()");
  await evaluate("Promise.all(window.__pendingDownloads)");
  const downloaded = await evaluate("window.__downloads[0].text");

  assert.equal(
    JSON.parse(downloaded.toString()).sections.find((section) => section.kind === "prompt").data
      .temperature,
    0,
    "explicit numeric zero remains valid",
  );
};

export const checkLocalEditors = async (context) => {
  await checkEditedLedger(context);
  const promptFile = context.fileFor("r20");

  await checkInvalidNumbers(context, promptFile);
  await checkExplicitZero(context, promptFile);
};
