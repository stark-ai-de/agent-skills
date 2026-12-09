// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { rename } from "node:fs/promises";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { publishRevision } from "../scripts/lib/report-store.mjs";
import { waitForBrowserCondition } from "./browser-cdp.mjs";

const checkInitialPreview = async ({ navigate, evaluate, url }) => {
  await navigate(url);
  assert.deepEqual(
    await evaluate(`({
    closed: document.querySelector('#preview-toolbox')?.open === false,
    footer: document.querySelector('footer #versions') !== null,
    noticeOutside: document.querySelector('#preview-toolbox #notice') === null,
    controlsHidden: !document.querySelector('#apply').checkVisibility()
  })`),
    { closed: true, footer: true, noticeOutside: true, controlsHidden: true },
  );

  await waitForBrowserCondition(
    () => evaluate("!!document.querySelector('iframe').contentWindow.visualReportView"),
    "Initial report iframe did not load",
  );

  await evaluate(
    `const f=document.querySelector('iframe').contentWindow;f.document.querySelector('details').open=true;f.scrollTo(0,300);const e=f.document.querySelector('[data-prompt-field="maxTokens"]');e.value='0';e.dispatchEvent(new Event('input',{bubbles:true}));`,
  );
  assert.equal(
    await evaluate("document.querySelector('iframe').contentWindow.visualReportView.isDirty()"),
    true,
  );
  assert.match(
    await evaluate(
      "document.querySelector('iframe').contentDocument.getElementById('report-json').textContent",
    ),
    /maxTokens": 1200/u,
  );
  assert.equal(
    await evaluate(
      "document.querySelector('iframe').contentDocument.querySelector('[data-prompt-field=maxTokens]').value",
    ),
    "0",
    "raw invalid input remains visible while source ledgers stay valid",
  );
};

const checkProtectedDraft = async ({ evaluate, managedReport, first, store }) => {
  const changed = structuredClone(managedReport);
  changed.nextAction = "Second revision for browser fixture";
  const second = await publishRevision(changed, store, { expected: first.revision });

  await waitForBrowserCondition(
    () => evaluate("document.getElementById('notice').textContent.includes('Neuer Stand')"),
    "New revision notice did not appear",
  );

  await evaluate("document.getElementById('apply').click()");
  const blockedFrameUrl = await evaluate("document.querySelector('iframe').src");

  assert.ok(blockedFrameUrl.includes(first.revision), "dirty draft blocks replacement");
  assert.match(
    await evaluate("document.getElementById('notice').textContent"),
    /Entwurf geschützt/u,
  );
  await evaluate(
    "document.getElementById('discard').checked=true;document.getElementById('apply').click()",
  );

  await waitForBrowserCondition(
    () =>
      evaluate(
        `document.querySelector('iframe').contentWindow.location.href.includes('${second.revision}') && !!document.querySelector('iframe').contentWindow.visualReportView`,
      ),
    "Second revision iframe did not load",
  );

  await delay(50);

  const restored = await evaluate(
    "({open:document.querySelector('iframe').contentDocument.querySelector('details').open,scroll:document.querySelector('iframe').contentWindow.scrollY,dirty:document.querySelector('iframe').contentWindow.visualReportView.isDirty()})",
  );

  assert.equal(restored.open, true);
  assert.ok(restored.scroll > 0);
  assert.equal(restored.dirty, false);

  return { changed, second };
};

const checkRestoredPreview = async (evaluate) => {
  const retried = await evaluate(
    "({open:document.querySelector('iframe').contentDocument.querySelector('details').open,scroll:document.querySelector('iframe').contentWindow.scrollY,dirty:document.querySelector('iframe').contentWindow.visualReportView.isDirty(),notice:document.getElementById('notice').textContent})",
  );

  assert.equal(retried.open, true, "reader details survive the failed revision and retry");
  assert.ok(retried.scroll > 0, "reader scroll survives the failed revision and retry");
  assert.equal(retried.dirty, false);
  assert.match(retried.notice, /Aktueller Stand übernommen/u);
};

const checkRevisionRetry = async ({ changed, second, store, requests, evaluate }) => {
  const thirdReport = structuredClone(changed);
  thirdReport.nextAction = "Temporarily unavailable revision for browser fixture";
  const third = await publishRevision(thirdReport, store, { expected: second.revision });
  const revisionHtml = path.join(store, "revisions", third.revision, "report.html");
  const unavailableHtml = `${revisionHtml}.temporarily-unavailable`;
  await rename(revisionHtml, unavailableHtml);

  await waitForBrowserCondition(
    () => evaluate("document.getElementById('notice').textContent.includes('Neuer Stand')"),
    "Corrupt revision notice did not appear",
  );

  await evaluate("document.getElementById('apply').click()");

  await waitForBrowserCondition(
    () => evaluate("document.getElementById('notice').textContent.includes('erneut zu versuchen')"),
    "Retry notice did not appear",
  );

  assert.match(
    await evaluate("document.getElementById('notice').textContent"),
    /erneut zu versuchen/u,
  );
  assert.equal(
    await evaluate("!!document.querySelector('iframe').contentWindow.visualReportView"),
    false,
  );

  const failedRequests = requests.filter((url) =>
    url.includes(`/revision/${third.revision}/report.html`),
  );

  assert.equal(failedRequests.length, 1, "failed revision request is not repeated by polling");
  await delay(1600);
  assert.equal(
    requests.filter((url) => url.includes(`/revision/${third.revision}/report.html`)).length,
    1,
    "failed revision remains user-retryable without accidental navigation",
  );
  await rename(unavailableHtml, revisionHtml);
  await evaluate("document.getElementById('apply').click()");

  await waitForBrowserCondition(
    () =>
      evaluate(
        `document.querySelector('iframe').contentWindow.location.href.includes('${third.revision}') && !!document.querySelector('iframe').contentWindow.visualReportView`,
      ),
    "Retried revision iframe did not load",
  );

  await checkRestoredPreview(evaluate);
};

export const checkManagedPreview = async (context) => {
  await checkInitialPreview(context);
  const updated = await checkProtectedDraft(context);

  await checkRevisionRetry({ ...context, ...updated });
};
