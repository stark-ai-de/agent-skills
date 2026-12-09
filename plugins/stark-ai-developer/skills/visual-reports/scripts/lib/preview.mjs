// Read-only session-owned loopback preview. SPDX-License-Identifier: Apache-2.0
import http from "node:http";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { promisify } from "node:util";
import { currentRevision, history, readRevision } from "./report-store.mjs";

const previewPage = (runtime) =>
  `<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Visual Reports · Vorschau</title><style>html,body{margin:0;height:100%;font:15px system-ui;background:#202124;color:#e7e7e5}body{display:flex;flex-direction:column}footer{padding:.7rem 1rem;display:flex;gap:.6rem;flex-wrap:wrap;align-items:center;border-top:1px dashed #666}button,select{font:inherit;color:inherit;background:#292b2f;border:1px solid #888;padding:.4rem}a{color:#a9d9cf}iframe{flex:1;width:100%;border:0;min-height:0}#notice{margin:.35rem 0;font-size:.85rem;color:#b6b7ba}details>summary{cursor:pointer;font-size:.85rem}details .controls{display:flex;gap:.6rem;flex-wrap:wrap;align-items:center;margin-top:.6rem}.tool-caption{font-size:.85rem;color:#b6b7ba}button:focus-visible,select:focus-visible,a:focus-visible{outline:2px solid #a9d9cf}label{display:flex;gap:.4rem;align-items:center}</style><iframe id="report" title="Vollständiger Report"></iframe><footer aria-label="Vorschau-Tooling"><details id="preview-toolbox"><summary>Vorschau-Werkzeuge · Versionen &amp; Export</summary><p class="tool-caption">Bedienung der Vorschau, kein Teil des Reportinhalts.</p><div class="controls"><label>Version <select id="versions" aria-label="Version"></select></label><button id="apply">Übernehmen</button><button id="draft">Entwurf exportieren</button><label><input id="discard" type="checkbox">Ungesicherten Entwurf verwerfen</label><a id="html" target="_blank" rel="noopener">HTML einzeln öffnen</a><a id="md">Markdown</a><a id="json">JSON</a></div></details><p id="notice" role="status" aria-live="polite">Wird geladen …</p></footer><script>${runtime}</script></html>`;

const reportTypes = {
  html: "text/html; charset=utf-8",
  md: "text/plain; charset=utf-8",
  json: "application/json",
};

const readPreviewRoute = async (directory, pathname, page, digest) => {
  if (pathname === "/") {
    return {
      body: page,
      type: reportTypes.html,
      policy: `default-src 'none'; script-src 'sha256-${digest}'; style-src 'unsafe-inline'; frame-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'`,
    };
  }

  if (pathname === "/current") {
    const current = await currentRevision(directory);
    // History derives from the same pointer; a concurrent update appears next poll.
    const entries = await history(directory, { head: current?.revision ?? null });

    return { body: JSON.stringify({ ...current, history: entries }), type: reportTypes.json };
  }

  const match = pathname.match(
    /^\/revision\/(?<revision>\d{13}-[a-f0-9-]{36})\/report\.(?<format>html|md|json)$/u,
  );

  if (!match) {
    return null;
  }

  const { revision, format } = match.groups;
  const output = await readRevision(directory, revision);

  return { body: output[format], type: reportTypes[format] };
};

const sendPreviewRoute = async ({ directory, page, digest }, request, response, headers) => {
  const url = new URL(request.url, "http://localhost");
  const route = await readPreviewRoute(directory, url.pathname, page, digest);

  if (!route) {
    response.writeHead(404, headers);
    response.end("Not found");

    return;
  }

  if (route.policy) {
    headers["Content-Security-Policy"] = route.policy;
  }

  response.writeHead(200, { ...headers, "Content-Type": route.type });
  response.end(request.method === "HEAD" ? undefined : route.body);
};

const requestHandler = (directory, page, digest) => async (request, response) => {
  const headers = {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  };

  try {
    if (request.method !== "GET" && request.method !== "HEAD") {
      response.writeHead(405, headers);
      response.end();

      return;
    }

    if (!/^(?:localhost|127\.0\.0\.1):\d+$/u.test(request.headers.host ?? "")) {
      response.writeHead(403, headers);
      response.end("Loopback Host required");

      return;
    }

    await sendPreviewRoute({ directory, page, digest }, request, response, headers);
  } catch (error) {
    response.writeHead(500, { ...headers, "Content-Type": "text/plain" });
    response.end(
      `Preview unavailable: ${error.code ?? error.name}. Inspect the local CLI for the store state.`,
    );
  }
};

export const serveReport = async function serveReport(directory, { port = 0 } = {}) {
  if (!Number.isInteger(port) || port < 0 || port > 65_535) {
    throw new TypeError("Invalid preview port");
  }

  if (!(await currentRevision(directory))) {
    throw new Error("Create a managed report before previewing it");
  }

  const runtime = await readFile(new URL("../../assets/preview.js", import.meta.url), "utf-8");
  const digest = createHash("sha256").update(runtime).digest("base64");
  const server = http.createServer(requestHandler(directory, previewPage(runtime), digest));

  const { promise: listening, resolve, reject } = Promise.withResolvers();
  server.once("error", reject);
  server.listen(port, "127.0.0.1", resolve);

  try {
    await listening;
  } finally {
    server.removeListener("error", reject);
  }

  return {
    server,
    url: `http://localhost:${server.address().port}/`,
    close: promisify(server.close).bind(server),
  };
};
