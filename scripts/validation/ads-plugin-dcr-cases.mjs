import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { unzipSync } from "fflate";
import { fixture, repositoryRoot } from "./ads-plugin-test-fixture.mjs";
import {
  buildAdsPluginEntries,
  packageAdsPlugin,
  validateAdsPluginArchive,
} from "../plugin/package-ads-plugin.mjs";
import { encodeZipStoreV1 } from "../lib/reproducible-archive.mjs";

const serverUrl = "https://ads-fixture.stark-ai.de/mcp";

const runAdsCli = (script, options) =>
  spawnSync(process.execPath, [path.join(repositoryRoot, "scripts/plugin", script), ...options], {
    encoding: "utf-8",
  });

test("DCR preview uses the shared provider endpoints and no provided client ID", (t) => {
  const root = fixture(t);
  const { entries } = buildAdsPluginEntries({ root, serverUrl, oauthClientMode: "dcr" });
  const files = unzipSync(encodeZipStoreV1(entries));
  const server = JSON.parse(Buffer.from(files[".mcp.json"])).mcpServers["openai-ads"];
  const { auth } = server.extensions["com.openai"];
  const receipt = JSON.parse(Buffer.from(files["SOURCE-MANIFEST.json"]));

  assert.equal(server.url, serverUrl);
  assert.equal(auth.type, "oauth");
  assert.deepEqual(auth.client, { mode: "dcr" });
  assert.equal(auth.authorizationUrl, "https://ads-fixture.stark-ai.de/oauth/v2/authorize");
  assert.equal(auth.tokenUrl, "https://ads-fixture.stark-ai.de/oauth/v2/token");
  assert.deepEqual(auth.baseScopes, ["ads:read", "offline_access"]);
  assert.equal(receipt.oauthClientMode, "dcr");
  assert.equal(receipt.oauthClientId, undefined);

  for (const oauthClientMode of ["invalid", "", null, true, 123, [], {}]) {
    assert.throws(
      () => buildAdsPluginEntries({ root, serverUrl, oauthClientMode }),
      /must be provided or dcr/u,
    );
  }

  assert.throws(
    () =>
      buildAdsPluginEntries({ root, serverUrl, oauthClientMode: "dcr", oauthClientId: "fixed" }),
    /client ID/u,
  );
});

test("DCR packaging cannot replace the default provided-client ZIP", (t) => {
  const root = fixture(t);
  const options = { root, serverUrl };
  const production = packageAdsPlugin(options);
  const productionBytes = fs.readFileSync(production.output);
  const preview = packageAdsPlugin({ ...options, oauthClientMode: "dcr" });

  assert.equal(preview.output, production.output.replace(/\.zip$/u, "-dcr-preview.zip"));
  assert.notEqual(path.basename(preview.output), path.basename(production.output));
  assert.deepEqual(fs.readFileSync(production.output), productionBytes);
  assert.throws(
    () => packageAdsPlugin({ ...options, oauthClientMode: "dcr", output: production.output }),
    /cannot overwrite the canonical Ads plugin archive/u,
  );
  assert.deepEqual(fs.readFileSync(production.output), productionBytes);
});

test("DCR output protects the canonical archive on case-insensitive filesystems", (t) => {
  const root = fixture(t);
  const production = packageAdsPlugin({ root, serverUrl });
  const productionBytes = fs.readFileSync(production.output);
  const output = production.output.replace("stark-ai-ads-", "STARK-AI-ADS-");

  assert.throws(
    () => packageAdsPlugin({ root, serverUrl, oauthClientMode: "dcr", output }),
    /cannot overwrite the canonical Ads plugin archive/u,
  );
  assert.deepEqual(fs.readFileSync(production.output), productionBytes);
});

test("each archive mode validates only against its explicit configuration", (t) => {
  const root = fixture(t);
  const options = { root, serverUrl };
  const provided = packageAdsPlugin(options);
  const explicitProvided = packageAdsPlugin({ ...options, oauthClientMode: "provided" });
  const dcr = packageAdsPlugin({ ...options, oauthClientMode: "dcr" });
  const repeatedDcr = packageAdsPlugin({ ...options, oauthClientMode: "dcr" });

  assert.equal(provided.sha256, explicitProvided.sha256);
  assert.equal(dcr.sha256, repeatedDcr.sha256);
  assert.deepEqual(validateAdsPluginArchive({ ...options, archive: provided.output }).errors, []);
  assert.deepEqual(
    validateAdsPluginArchive({ ...options, oauthClientMode: "dcr", archive: dcr.output }).errors,
    [],
  );
  assert.match(
    validateAdsPluginArchive({ ...options, archive: dcr.output }).errors.join("\n"),
    /differs from.*deployment configuration/u,
  );
  assert.match(
    validateAdsPluginArchive({
      ...options,
      oauthClientMode: "dcr",
      archive: provided.output,
    }).errors.join("\n"),
    /differs from.*deployment configuration/u,
  );
});

test("CLI carries DCR configuration through packaging and archive validation", (t) => {
  const root = fixture(t);
  const archive = path.join(root, "dist/openai/cli-dcr-preview.zip");
  const args = ["--root", root, "--server-url", serverUrl, "--oauth-client-mode", "dcr"];
  const packaged = runAdsCli("package-ads-plugin.mjs", [...args, "--output", archive]);
  assert.equal(packaged.status, 0, packaged.stderr);
  const validated = runAdsCli("validate-ads-plugin.mjs", [...args, "--archive", archive]);
  assert.equal(validated.status, 0, validated.stderr);
  assert.match(validated.stdout, /archive matches canonical inputs/u);

  const missingServer = runAdsCli("validate-ads-plugin.mjs", [
    "--root",
    root,
    "--oauth-client-mode",
    "dcr",
  ]);

  assert.equal(missingServer.status, 1);
  assert.match(missingServer.stderr, /requires --server-url/u);
});
