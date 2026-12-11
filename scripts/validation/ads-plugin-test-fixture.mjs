import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ADS_PLUGIN_SOURCE } from "../plugin/ads-plugin-source.mjs";

export const themeAssets = [
  ["logo", "logo.png", 512],
  ["logoDark", "logo-dark.png", 512],
  ["composerIcon", "composer-icon.png", 128],
  ["composerIconDark", "composer-icon-dark.png", 128],
];

export const fixture = function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ads-plugin-contract-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  for (const relative of [
    "plugin-sources/registry.json",
    ADS_PLUGIN_SOURCE,
    "plugin-sources/stark-ai-ads/source.schema.json",
    ...themeAssets.map(([, asset]) => `plugin-sources/stark-ai-ads/assets/${asset}`),
    "LICENSE",
  ]) {
    const target = path.join(root, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(path.join(repositoryRoot, relative), target);
  }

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
