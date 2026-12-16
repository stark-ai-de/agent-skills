import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { unzipSync } from "fflate";
import { fixture } from "./ads-plugin-test-fixture.mjs";
import { buildAdsPluginEntries, packageAdsPlugin } from "../plugin/package-ads-plugin.mjs";
import { encodeZipStoreV1 } from "../lib/reproducible-archive.mjs";

const serverUrl = "https://ads-fixture.stark-ai.de/mcp";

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
  assert.throws(
    () => buildAdsPluginEntries({ root, serverUrl, oauthClientMode: "invalid" }),
    /must be provided or dcr/u,
  );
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
  const preview = packageAdsPlugin({ ...options, oauthClientMode: "dcr" });

  assert.equal(preview.output, production.output.replace(/\.zip$/u, "-dcr-preview.zip"));
  assert.notEqual(path.basename(preview.output), path.basename(production.output));
  assert.throws(
    () => packageAdsPlugin({ ...options, oauthClientMode: "dcr", output: production.output }),
    /cannot overwrite the canonical Ads plugin archive/u,
  );
});
