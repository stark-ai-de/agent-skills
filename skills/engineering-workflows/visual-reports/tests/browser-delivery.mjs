// Opt-in test against an already-running, isolated Chromium CDP endpoint.
// Starts no browser, installs nothing; writes/removes only temporary report fixtures.
// Usage: node tests/browser-delivery.mjs ws://LOOPBACK/devtools/browser/ID
// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { exampleReport, recipes } from "../assets/report-recipes.mjs";
import { parseMarkdown } from "../scripts/lib/markdown-input.mjs";
import { publishRevision } from "../scripts/lib/report-store.mjs";
import { serveReport } from "../scripts/lib/preview.mjs";

import { checkMixedExport } from "./browser-delivery-exports.mjs";
import { checkOfflineFiles } from "./browser-delivery-files.mjs";
import { checkLocalEditors } from "./browser-delivery-editors.mjs";
import { checkManagedPreview } from "./browser-delivery-preview.mjs";
import { connectBrowser, waitForBrowserCondition } from "./browser-cdp.mjs";

const endpoint = new URL(process.argv[2] ?? "invalid:");

assert.ok(
  endpoint.protocol === "ws:" && ["127.0.0.1", "localhost"].includes(endpoint.hostname),
  "Supply an isolated loopback CDP browser endpoint",
);

const { send, requests, errors, close } = await connectBrowser(new WebSocket(endpoint), 15_000);

const directory = await mkdtemp(path.join(tmpdir(), "report-browser-delivery-"));
let pageSessionId;
let preview;
let target;

try {
  target = await send("Target.createTarget", { url: "about:blank" });

  const { sessionId } = await send("Target.attachToTarget", {
    targetId: target.targetId,
    flatten: true,
  });

  pageSessionId = sessionId;
  const page = (method, params = {}) => send(method, params, sessionId);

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

  const captureDownloads = async function captureDownloads() {
    await evaluate(`(() => {
      window.__downloads = [];
      window.__pendingDownloads = [];
      window.__downloadBlobs = new Map();
      const create = URL.createObjectURL.bind(URL);
      URL.createObjectURL = (blob) => {
        const url = create(blob);
        window.__downloadBlobs.set(url, blob);
        return url;
      };
      const click = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function() {
        if (this.download) window.__pendingDownloads.push((async () => {
          const text = await window.__downloadBlobs.get(this.href).text();
          window.__downloads.push({name: this.download, text});
        })());
        else click.call(this);
      };
    })()`);
  };

  await page("Page.enable");
  await page("Runtime.enable");
  await page("Network.enable");
  await page("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await page("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "reduce" }],
  });

  const navigate = async function navigate(url) {
    await evaluate("globalThis.visualReportView?.discardDraft()");
    const result = await page("Page.navigate", { url });
    assert.ok(!result.errorText, result.errorText);

    await waitForBrowserCondition(
      () =>
        evaluate(`location.href === ${JSON.stringify(url)} && document.readyState === 'complete'`),
      `Page did not finish: ${url}`,
    );
  };

  const mixed = parseMarkdown(
    await readFile(new URL("../assets/completion-example.md", import.meta.url), "utf-8"),
  );

  const promptFixture = exampleReport("r20");
  mixed.sections.push(promptFixture.sections[0]);
  mixed.sources.push(...promptFixture.sources);
  const reports = [...recipes.map((r) => exampleReport(r.id)), mixed];

  const { files, fileChecks, noScriptChecks } = await checkOfflineFiles({
    directory,
    reports,
    page,
    navigate,
    evaluate,
  });

  await page("Emulation.setScriptExecutionDisabled", { value: false });
  await navigate(files.at(-1));
  const reducedMotion = [{ name: "prefers-reduced-motion", value: "reduce" }];

  try {
    await page("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: false,
    });

    const layout = await evaluate(`(() => {
      const box = (selector) => {
        const { left, right, width } = document.querySelector(selector).getBoundingClientRect();
        return { left, right, width };
      };
      return { header:box('header'), main:box(document.querySelector('.topic-guide') ? '.topic-guide' : 'main'), footer:box('footer'), pageWidth:innerWidth };
    })()`);

    for (const area of ["main", "footer"]) {
      assert.ok(
        Math.abs(layout[area].left - layout.header.left) <= 1,
        `${area} left edge: ${JSON.stringify(layout)}`,
      );
      assert.ok(
        Math.abs(layout[area].width - layout.header.width) <= 1,
        `${area} width: ${JSON.stringify(layout)}`,
      );
    }

    assert.ok(
      layout.footer.right <= layout.pageWidth + 1,
      `footer fits viewport: ${JSON.stringify(layout)}`,
    );

    await evaluate("document.querySelector('#report-toolbox').open = true");
    await page("Emulation.setEmulatedMedia", { media: "print", features: reducedMotion });

    const printed = await evaluate(`(() => {
      const note = document.querySelector('.print-note');
      const toolbox = document.querySelector('#report-toolbox');
      const exportButton = document.querySelector('#export-json');
      return {
        noteVisible: getComputedStyle(note).display !== 'none' && note.getClientRects().length > 0,
        noteText: note.textContent,
        toolboxOpen: toolbox.open,
        toolboxHidden: getComputedStyle(toolbox).display === 'none' && !toolbox.checkVisibility(),
        exportHidden: !exportButton.checkVisibility()
      };
    })()`);

    assert.equal(printed.noteVisible, true, "print provenance note is visible");
    assert.match(printed.noteText, /Nutzerbearbeitungen sind keine neue Quellenprüfung/u);
    assert.match(printed.noteText, /Original-Snapshot bleibt getrennt erhalten/u);
    assert.equal(
      printed.toolboxOpen,
      true,
      "print visibility must not depend on closing the live toolbox",
    );
    assert.equal(printed.toolboxHidden, true);
    assert.equal(printed.exportHidden, true);
  } finally {
    await page("Emulation.setEmulatedMedia", { media: "screen", features: reducedMotion });
    await page("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: false,
    });
  }

  assert.equal(
    requests.filter((url) => /^https?:/u.test(url)).length,
    0,
    "standalone reports must request no network",
  );
  await page("Emulation.setScriptExecutionDisabled", { value: false });
  await page("Network.emulateNetworkConditions", {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  });
  await navigate(files.at(-1));
  await page("Emulation.setDeviceMetricsOverride", {
    width: 320,
    height: 800,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await evaluate("document.documentElement.style.fontSize='30px'");
  assert.equal(
    await evaluate("document.documentElement.scrollWidth>innerWidth+1"),
    false,
    "320px with 200% text size",
  );
  await evaluate("document.querySelector('.skip').focus()");
  await page("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "Enter",
    code: "Enter",
    windowsVirtualKeyCode: 13,
  });
  await page("Input.dispatchKeyEvent", {
    type: "keyUp",
    key: "Enter",
    code: "Enter",
    windowsVirtualKeyCode: 13,
  });
  assert.equal(await evaluate("location.hash"), "#content", "keyboard skip link");

  const fileFor = (id) => files[reports.findIndex((report) => report.id === id)];

  await checkLocalEditors({ navigate, evaluate, captureDownloads, fileFor });
  await checkMixedExport({
    directory,
    mixedFile: files.at(-1),
    page,
    navigate,
    evaluate,
    captureDownloads,
  });
  const store = path.join(directory, "managed");
  const managedReport = exampleReport("r20");
  const first = await publishRevision(managedReport, store);
  preview = await serveReport(store);
  await checkManagedPreview({
    navigate,
    evaluate,
    url: preview.url,
    managedReport,
    first,
    store,
    requests,
  });
  assert.equal(errors.length, 0, errors.join("\n"));
  console.log(
    JSON.stringify(
      {
        fileChecks,
        noScriptChecks,
        fileNetworkRequests: 0,
        narrowWidth: 390,
        textZoom: "200% at 320px",
        keyboardSkipLink: "pass",
        reducedMotion: "pass",
        localEditors: "pass",
        httpPreview: "pass",
        revisionNoticeAndDraftProtection: "pass",
        failedRevisionRetry: "pass",
        restoredDetailsAndScroll: "pass",
        browserExceptions: errors.length,
      },
      null,
      2,
    ),
  );
} finally {
  if (preview && pageSessionId) {
    await send("Page.navigate", { url: "about:blank" }, pageSessionId).catch(() => undefined);
  }

  if (target) {
    await send("Target.closeTarget", { targetId: target.targetId }).catch(() => undefined);
  }

  if (preview) {
    const closed = preview.close();
    preview.server.closeAllConnections?.();
    await closed;
  }

  close();
  await rm(directory, { recursive: true, force: true });
}
