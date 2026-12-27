import { copyFixtureFiles } from "./lib/release-fixture-files.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { unzipSync } from "fflate";
import { ADS_PLUGIN_SOURCE } from "../plugin/ads-plugin-source.mjs";
import { buildAdsPluginEntries } from "../plugin/package-ads-plugin.mjs";
import { encodeZipStoreV1 } from "../lib/reproducible-archive.mjs";

export const themeAssets = [
  ["logo", "logo.png", 512],
  ["logoDark", "logo-dark.png", 512],
  ["composerIcon", "composer-icon.png", 128],
  ["composerIconDark", "composer-icon-dark.png", 128],
];

export const fixture = function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ads-plugin-contract-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  copyFixtureFiles(repositoryRoot, root, [
    "plugin-sources/registry.json",
    ADS_PLUGIN_SOURCE,
    "plugin-sources/stark-ai-ads/source.schema.json",
    ...themeAssets.map(([, asset]) => `plugin-sources/stark-ai-ads/assets/${asset}`),
    "LICENSE",
  ]);

  const skill = path.join(root, skillSource);
  fs.mkdirSync(path.join(skill, "agents"), { recursive: true });
  fs.mkdirSync(path.join(skill, "references"));

  for (const [file, content] of Object.entries({
    "SKILL.md":
      "---\nname: openai-advertiser-api\ndescription: Inspect Ads data or apply authorized Ads changes.\n---\n\n# OpenAI Advertiser API\n\nUse the connected tools.\n",
    "agents/openai.yaml":
      'interface:\n  display_name: "OpenAI Advertiser API"\n  short_description: "Inspect and manage OpenAI advertising"\n  default_prompt: "Use $openai-advertiser-api to inspect my Ads account."\npolicy:\n  products: [CHAT, CODEX]\n  allow_implicit_invocation: true\n',
    "references/example.md": "# Example\n\nCanonical bytes stay unchanged.\n",
  })) {
    fs.writeFileSync(path.join(skill, file), content);
  }

  execFileSync("git", ["init", "--quiet", root]);
  execFileSync("git", ["-C", root, "add", "."]);

  return root;
};

export const repositoryRoot = path.resolve(import.meta.dirname, "../..");
export const skillSource = "skills/engineering-workflows/openai-advertiser-api";

export const archiveFixture = (t, serverUrl) => {
  const root = fixture(t);
  const { entries } = buildAdsPluginEntries({ root, serverUrl, oauthClientId: "review-client" });
  const files = unzipSync(encodeZipStoreV1(entries));
  const manifest = JSON.parse(Buffer.from(files[".codex-plugin/plugin.json"]));

  return { root, files, manifest, assertApprovedArtwork: () => assertApprovedArtwork(files) };
};

const assertApprovedArtwork = (files) => {
  // The published 0.1.3 artwork intentionally uses identical monochrome files for both themes.
  assert.deepEqual(files["assets/logo.png"], files["assets/logo-dark.png"]);
  assert.deepEqual(files["assets/composer-icon.png"], files["assets/composer-icon-dark.png"]);

  const approvedArtwork = {
    "logo.png": "284b10398d4ef664d5986e50c167ec696fe9d4457a3281118dc58ac132613522",
    "composer-icon.png": "9bef2fca678d635dd04feca2bf7fd1e0dde3a9361df1bb49e20a5dfd8725bcb1",
  };

  for (const [asset, digest] of Object.entries(approvedArtwork)) {
    assert.equal(createHash("sha256").update(files[`assets/${asset}`]).digest("hex"), digest);
  }
};
