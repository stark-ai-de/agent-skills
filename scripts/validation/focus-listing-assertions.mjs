import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { load as parseYaml } from "js-yaml";
import path from "node:path";
import { listTrackedSourceFiles } from "../lib/git-source-files.mjs";
import { focusSkillSource } from "../lib/focus-skill-source.mjs";

export const assertFocusListing = (plugin, readme) => {
  const site = "https://stark-ai-de.github.io/agent-skills";
  const website = `${site}/plugins/stark-ai-focus/`;
  const listing = plugin.extensions["com.openai"].interface;

  assert.equal(listing.displayName, "stark AI Focus");
  assert.equal(plugin.homepage, website);
  assert.equal(plugin.repository, "https://github.com/stark-ai-de/agent-skills");
  assert.equal(listing.websiteURL, website);
  assert.equal(listing.supportURL, `${site}/support/#focus`);
  assert.equal(listing.privacyPolicyURL, `${site}/privacy/#focus`);
  assert.equal(listing.termsOfServiceURL, `${site}/terms/#focus`);
  assert.ok(readme.toString().includes(website));
};

export const assertPayload = (files, openaiTarget = false, root = process.cwd()) => {
  const skills = [...files.keys()].filter((file) => file.endsWith("/SKILL.md")).toSorted();
  assert.deepEqual(skills, ["skills/bionic-reading/SKILL.md", "skills/focus-mode/SKILL.md"]);
  const provenance = JSON.parse(files.get("source-manifest.json"));

  const canonical = new Map(
    ["bionic-reading", "focus-mode"].flatMap((name) => {
      const source = focusSkillSource(root, provenance.channel, name);

      return listTrackedSourceFiles(root, path.join(root, source), source).map((file) => [
        `skills/${name}/${file.relative}`,
        readFileSync(path.join(root, file.gitPath)),
      ]);
    }),
  );

  assert.deepEqual(
    [...files.keys()].filter((name) => name.startsWith("skills/")).toSorted(),
    [...canonical.keys()].toSorted(),
  );
  assert.deepEqual(
    Object.keys(provenance.files).toSorted(),
    [...files.keys()].filter((name) => name !== "source-manifest.json").toSorted(),
  );

  for (const [name, data] of files) {
    if (name !== "source-manifest.json") {
      assert.equal(provenance.files[name], createHash("sha256").update(data).digest("hex"));
    }

    if (name.startsWith("skills/")) {
      assert.deepEqual(data, canonical.get(name));
    }

    if (openaiTarget && name === ".codex-plugin/plugin.json") {
      continue;
    }

    assert.doesNotMatch(name, /(?:node_modules|\.codex-plugin|(?:^|\/)hooks\/|\.(?:js|exe|sh)$)/u);
  }

  assert.equal(
    [...files.keys()].filter(
      (name) => name.startsWith("skills/focus-mode/references/profiles/") && name.endsWith(".md"),
    ).length,
    5,
  );
  assert.ok(files.has("skills/focus-mode/THIRD_PARTY_NOTICES.md"));
};

export const assertNativeManifest = (files, endpoint, plugin) => {
  const nativePlugin = JSON.parse(files.get(".codex-plugin/plugin.json"));

  for (const skill of ["bionic-reading", "focus-mode"]) {
    const yaml = parseYaml(files.get(`skills/${skill}/agents/openai.yaml`).toString());
    assert.deepEqual(yaml.policy, { allow_implicit_invocation: true });
  }

  assert.equal(nativePlugin.version, plugin.version);
  assert.deepEqual(nativePlugin.interface, plugin.extensions["com.openai"].interface);
  assert.equal(nativePlugin.skills, "./skills/");
  assert.deepEqual(
    nativePlugin.extensions["com.openai"].review,
    plugin.extensions["com.openai"].review,
  );
  assert.deepEqual(
    nativePlugin.extensions["com.openai"].publication,
    plugin.extensions["com.openai"].publication,
  );
  assert.equal(nativePlugin.mcpServers, "./.mcp.json");
  assert.deepEqual(JSON.parse(files.get(".mcp.json")), {
    mcpServers: {
      focus: { url: endpoint, extensions: { "com.openai": { auth: { type: "none" } } } },
    },
  });
};
