import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { resolveSiteBuild } from "../src/lib/site-build.mjs";
import { matchRows } from "../src/lib/explorer-matches.ts";

const installPages = readdirSync(new URL("../src/pages/install/", import.meta.url));

assert.ok(installPages.includes("[host].astro"), "Install pages must use the dynamic host route.");

assert.ok(
  !installPages.some((name) => name === "pi" || name.startsWith("pi.")),
  "Pi must use /install/[host]; a static Pi page or directory would shadow that route.",
);

assert.deepEqual(resolveSiteBuild({}), { basePath: "/agent-skills", isPreview: false });

const valid = { AGENT_SKILLS_PREVIEW_PR: "95", AGENT_SKILLS_PREVIEW_SHA: "a".repeat(40) };

assert.deepEqual(resolveSiteBuild(valid), {
  basePath: "/agent-skills-preview/pr-95",
  isPreview: true,
  pr: "95",
  sha: "a".repeat(40),
});

for (const pr of [
  undefined,
  "",
  "0",
  "-1",
  "01",
  "95/../../agent-skills",
  "95\n",
  "https://example.test",
]) {
  assert.throws(
    () => resolveSiteBuild({ ...valid, AGENT_SKILLS_PREVIEW_PR: pr }),
    /Preview builds require/u,
  );
}

for (const sha of [
  undefined,
  "",
  "main",
  "A".repeat(40),
  "a".repeat(39),
  "a".repeat(41),
  `${"a".repeat(40)}\n`,
]) {
  assert.throws(
    () => resolveSiteBuild({ ...valid, AGENT_SKILLS_PREVIEW_SHA: sha }),
    /Preview builds require/u,
  );
}

console.log(
  "Site build target: production default, isolated PR path and invalid/partial configuration checks passed.",
);

const row = (collection, hosts) => ({
  collection,
  category: "engineering-workflows",
  text: "example",
  element: { hidden: false },
  hosts,
  commands: hosts.map((host) => ({ dataset: { installHost: host }, hidden: false })),
});

const memory = row("agent-memory", ["codex", "pi"]);
const other = row("architecture", ["codex"]);
const rows = [memory, other];
const choice = { host: new Set(["pi"]), category: new Set(), collection: new Set() };
const matches = matchRows(rows, [], choice);

assert.equal(matches.get("visible"), 1);

assert.equal(matches.get("agent-memory"), 1);

assert.equal(other.element.hidden, true);

assert.equal(memory.commands[0].hidden, true);

assert.equal(memory.commands[1].hidden, false);

choice.host.clear();

assert.equal(matchRows(rows, [], choice).get("visible"), 2);

assert.equal(memory.commands[0].hidden, false);
