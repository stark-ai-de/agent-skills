import assert from "node:assert/strict";
import { selectAvailability } from "../lib/plugin-availability.mjs";
import { loadPluginCatalog } from "../lib/plugin-catalog.mjs";
import { piSkillRoutes } from "../lib/standalone-installation.mjs";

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

assert.ok(focus.skillRefs.every(({ channel }) => channel === "candidate"));

assert.equal(ads.availability.outcome, "unknown");

assert.deepEqual(
  piSkillRoutes.map(({ skill }) => skill),
  ["hindsight-project-memory"],
);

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
