import { piCollectionCommand } from "../lib/agent-memory.mjs";
import assert from "node:assert/strict";
import { selectAvailability } from "../lib/plugin-availability.mjs";
import { loadPluginCatalog } from "../lib/plugin-catalog.mjs";
import {
  piSkillRoutes,
  standaloneRoutes,
  standaloneSkillInstallCommand,
} from "../lib/standalone-installation.mjs";

const [developer, tools, focus, ads] = loadPluginCatalog(process.cwd()).flatMap(
  ({ identities }) => identities,
);

assert.equal(developer.transport, "none");

assert.equal(tools.profile, "new-remote");

assert.notEqual(tools.version, developer.version);

assert.notEqual(tools.description, developer.description);

assert.notDeepEqual(tools.capabilities, developer.capabilities);

assert.notDeepEqual(tools.starters, developer.starters);

assert.notEqual(tools.listingUrl, developer.listingUrl);

assert.match(tools.listingUrl, /plugin_asdk_app_/u);

assert.deepEqual(
  developer.routes.map(({ installationKind }) => installationKind),
  ["directory", "portable-marketplace", "native-archive"],
);

assert.equal(focus.availability.outcome, "available");

assert.match(focus.listingUrl, /^https:\/\/chatgpt[.]com\/plugins\/plugin_asdk_app_/u);

assert.deepEqual(
  focus.skillRefs.map(({ name, channel, source }) => [name, channel, source]),
  [
    ["bionic-reading", "public", "skills/productivity/bionic-reading"],
    ["focus-mode", "public", "skills/productivity/focus-mode"],
  ],
);

assert.equal(ads.availability.outcome, "available");

assert.equal(ads.availability.evidenceRef, ads.listingUrl);

assert.ok(ads.availability.observedVersion);

assert.deepEqual(
  piSkillRoutes.map(({ skill }) => skill),
  ["grepai-repo-setup", "codegraph-ast-grep", "hindsight-project-memory", "karakeep-knowledge"],
);

assert.equal(
  piCollectionCommand,
  "npx skills@1.5.23 add stark-ai-de/agent-skills --skill grepai-repo-setup codegraph-ast-grep hindsight-project-memory karakeep-knowledge -a pi --copy",
);

for (const route of standaloneRoutes) {
  assert.ok(route.guide.sectionId && route.verification.sectionId);

  if (route.host === "pi") {
    assert.deepEqual(route.scopes, ["project"]);
    assert.deepEqual(route.platforms, ["Linux", "WSL"]);
    assert.deepEqual(route.commands, [
      `npx skills@1.5.23 add stark-ai-de/agent-skills --skill ${route.skill} -a pi --copy`,
    ]);
    continue;
  }

  const local = standaloneSkillInstallCommand(route.host, route.skill);
  assert.doesNotMatch(local, / -[gy]\b/u);
  assert.equal(standaloneSkillInstallCommand(route.host, route.skill, "global"), `${local} -g`);
}

const scope = {
  distributionId: tools.pluginId,
  profileId: tools.profile,
  kind: "directory",
  host: "chatgpt",
};

const record = {
  ...scope,
  observedAt: "2026-11-28",
  evidenceRef: "https://example.com",
  observedVersion: "1.4.1",
};

for (const outcome of ["available", "unavailable", "inconclusive"]) {
  assert.equal(selectAvailability([{ ...record, outcome }], scope).outcome, outcome);
}

const earlier = { ...record, observedAt: "2026-11-28T12:00:00Z", outcome: "available" };
const later = { ...record, observedAt: "2026-11-28T12:00:00.100Z", outcome: "unavailable" };

assert.equal(
  selectAvailability([later, earlier], scope).label,
  `Last observed unavailable on ${later.observedAt}`,
);

assert.equal(
  selectAvailability([earlier, { ...later, observedAt: "2026-11-28T12:00:00.000Z" }], scope)
    .outcome,
  "unknown",
);

assert.throws(
  () => selectAvailability([{ ...earlier, observedAt: "2026-02-30" }], scope),
  /Invalid observation time/u,
);

assert.equal(
  selectAvailability(
    [
      { ...record, outcome: "available" },
      { ...record, outcome: "unavailable" },
    ],
    scope,
  ).outcome,
  "unknown",
);

assert.equal(
  selectAvailability([{ ...record, outcome: "available" }], { ...scope, kind: "client-install" })
    .outcome,
  "unknown",
);

assert.equal(
  selectAvailability([{ ...record, outcome: "available" }], {
    ...scope,
    observedVersion: tools.version,
  }).outcome,
  "unknown",
);
