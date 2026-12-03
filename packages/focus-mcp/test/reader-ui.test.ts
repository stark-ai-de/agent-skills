import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { build } from "esbuild";
import { READER_RESOURCE_URI } from "../src/limits.ts";

const browserPath = () => {
  const dirs = (process.env.PATH ?? "").split(path.delimiter);
  const names = ["chromium", "google-chrome", "google-chrome-stable"];

  const paths = process.env.CHROME_BIN
    ? [process.env.CHROME_BIN]
    : names.flatMap((name) => dirs.map((directory) => path.join(directory, name)));

  const executable = paths.find(existsSync);
  assert.ok(
    executable,
    "Reader UI tests require Chromium or Chrome. Set CHROME_BIN to its executable.",
  );

  return executable;
};

const fixtureAssets = async () => {
  const filename = path.basename(new URL(READER_RESOURCE_URI).pathname);

  const [html, fixture] = await Promise.all([
    readFile(new URL(`../dist/reader-${filename}`, import.meta.url)),
    build({
      entryPoints: [fileURLToPath(new URL("reader-browser.ts", import.meta.url))],
      bundle: true,
      format: "esm",
      write: false,
    }),
  ]);

  return new Map<string, { type: string; body: string | Uint8Array }>([
    [
      "/",
      {
        type: "text/html",
        body: '<!doctype html><body><script type="module" src="/host.js"></script>',
      },
    ],
    ["/reader.html", { type: "text/html; charset=utf-8", body: html }],
    ["/host.js", { type: "text/javascript", body: fixture.outputFiles[0].contents }],
  ]);
};

const serve = async () => {
  const assets = await fixtureAssets();
  const report = Promise.withResolvers<string>();

  const server = createServer(async (req, res) => {
    if (req.url === "/result" && req.method === "POST") {
      let message = "";

      for await (const chunk of req) {
        message += chunk;
      }

      res.end();
      report.resolve(message);

      return;
    }

    if (req.url === "/reader-image-sentinel") {
      report.resolve("Reader requested an image from the passage");
    }

    const asset = assets.get(req.url ?? "");

    if (asset) {
      res.writeHead(200, { "content-type": asset.type }).end(asset.body);
    } else {
      res.writeHead(404).end();
    }
  });

  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  // SAFETY: listen() above establishes a TCP listener on an explicit loopback address.
  const { port } = server.address() as AddressInfo;

  return { server, report: report.promise, url: `http://127.0.0.1:${port}/` };
};

test("built Reader handles opening replays, retry, protected markup, control changes and exact copy in Chromium", async (t) => {
  const executable = browserPath();
  const { server, report, url } = await serve();
  const profile = await mkdtemp(path.join(tmpdir(), "focus-reader-chromium-"));

  const child = spawn(
    executable,
    [
      "--headless",
      "--disable-background-networking",
      "--disable-dev-shm-usage",
      "--no-first-run",
      `--user-data-dir=${profile}`,
      url,
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );

  let browserError = "";
  child.stderr.setEncoding("utf-8").on("data", (chunk: string) => {
    browserError = (browserError + chunk).slice(-4096);
  });
  const closed = once(child, "close");
  t.after(async () => {
    child.kill();
    await closed.catch(() => {});
    server.closeAllConnections();
    await server[Symbol.asyncDispose]();
    await rm(profile, { recursive: true, force: true, maxRetries: 3 });
  });

  const outcome = await Promise.race([
    report,
    closed.then(([code]) => `Chromium exited before reporting (${code})`),
    setTimeout(20_000, "Reader browser fixture timed out", { signal: t.signal, ref: false }),
  ]);

  assert.equal(outcome, "ok", browserError);
});
