import assert from "node:assert/strict";
import { test } from "node:test";
import { matchRows } from "../src/lib/explorer-matches.ts";

const portableHosts = ["codex", "cursor", "claude-code"];

const catalog = () =>
  [
    ["hindsight", "engineering", "agent-memory", [...portableHosts, "pi"], "restore decisions"],
    ["codegraph", "engineering", "agent-memory", [...portableHosts, "pi"], "verify callers"],
    ["compass", "engineering", "architecture", portableHosts, "repository decisions"],
    ["bionic", "productivity", undefined, portableHosts, "readable prose"],
    ["interviewer", "codex-operations", undefined, ["codex"], "repository decisions"],
  ].map(([name, category, collection, hosts, text]) => ({
    name,
    category,
    collection,
    hosts,
    text,
    element: { hidden: false },
    commands: hosts.map((host) => ({ dataset: { installHost: host }, hidden: false })),
  }));

const choice = ({ category = [], host = [], collection = [] } = {}) => ({
  category: new Set(category),
  host: new Set(host),
  collection: new Set(collection),
});

const visible = (rows) => rows.filter((row) => !row.element.hidden).map((row) => row.name);

test("an unfiltered catalog includes skills without a collection and counts every host", () => {
  const rows = catalog();
  const counts = matchRows(rows, [""], choice());

  assert.deepEqual(visible(rows), ["hindsight", "codegraph", "compass", "bionic", "interviewer"]);
  assert.equal(counts.get("visible"), 5);
  assert.equal(counts.get("all"), 5);
  assert.equal(counts.get("codex"), 5);
  assert.equal(counts.get("cursor"), 4);
  assert.equal(counts.get("claude-code"), 4);
  assert.equal(counts.get("pi"), 2);
  assert.equal(counts.get("agent-memory"), 2);
  assert.equal(counts.get("architecture"), 1);
  assert.equal(counts.has(undefined), false);
});

test("host and collection choices are unions, while different facets intersect", () => {
  const rows = catalog();
  const selected = choice({ host: ["pi", "claude-code"] });

  matchRows(rows, [], selected);
  assert.deepEqual(visible(rows), ["hindsight", "codegraph", "compass", "bionic"]);

  selected.collection.add("agent-memory");
  selected.collection.add("architecture");
  matchRows(rows, [], selected);
  assert.deepEqual(visible(rows), ["hindsight", "codegraph", "compass"]);

  selected.host.delete("claude-code");
  matchRows(rows, [], selected);
  assert.deepEqual(visible(rows), ["hindsight", "codegraph"]);

  selected.category.add("productivity");
  matchRows(rows, [], selected);
  assert.deepEqual(visible(rows), []);
});

test("category counts offer alternatives while respecting the selected host", () => {
  const rows = catalog();
  const counts = matchRows(rows, [], choice({ category: ["productivity"], host: ["codex"] }));

  assert.deepEqual(visible(rows), ["bionic"]);
  assert.equal(counts.get("all"), 5);
  assert.equal(counts.get("engineering"), 3);
  assert.equal(counts.get("productivity"), 1);
  assert.equal(counts.get("codex-operations"), 1);
  assert.equal(counts.get("codex"), 1);
  assert.equal(counts.get("cursor"), 1);
  assert.equal(counts.has("pi"), false);
  assert.equal(counts.has("agent-memory"), false);
});

test("an impossible combination retains counts for recoverable host and collection choices", () => {
  const rows = catalog();
  const counts = matchRows(rows, [], choice({ host: ["pi"], collection: ["architecture"] }));

  assert.deepEqual(visible(rows), []);
  assert.equal(counts.get("visible") ?? 0, 0);
  assert.equal(counts.get("agent-memory"), 2);
  assert.equal(counts.get("architecture") ?? 0, 0);
  assert.equal(counts.get("codex"), 1);
  assert.equal(counts.get("claude-code"), 1);
  assert.equal(counts.get("pi") ?? 0, 0);
  assert.equal(counts.get("all") ?? 0, 0);
});

test("every search term must match one row and search narrows facet counts", () => {
  const rows = catalog();
  const counts = matchRows(rows, ["repository", "decisions"], choice());

  assert.deepEqual(visible(rows), ["compass", "interviewer"]);
  assert.equal(counts.get("visible"), 2);
  assert.equal(counts.get("engineering"), 1);
  assert.equal(counts.get("codex-operations"), 1);
  assert.equal(counts.get("codex"), 2);
  assert.equal(counts.get("cursor"), 1);
  assert.equal(counts.has("agent-memory"), false);

  assert.equal(matchRows(rows, ["repository", "callers"], choice()).size, 0);
  assert.deepEqual(visible(rows), []);
});

test("search and facet selections both constrain results", () => {
  const rows = catalog();
  const counts = matchRows(rows, ["decisions"], choice({ collection: ["agent-memory"] }));

  assert.deepEqual(visible(rows), ["hindsight"]);
  assert.equal(counts.get("visible"), 1);
  assert.equal(counts.get("agent-memory"), 1);
  assert.equal(counts.get("architecture"), 1);
  assert.equal(counts.get("codex"), 1);
});

test("changing hosts updates commands even for a row hidden by an earlier search", () => {
  const rows = catalog();

  matchRows(rows, [], choice({ host: ["pi"] }));
  assert.deepEqual(
    rows[0].commands.map((command) => command.hidden),
    [true, true, true, false],
  );

  const selected = choice({ host: ["codex", "claude-code"] });
  matchRows(rows, ["repository"], selected);
  assert.equal(rows[0].element.hidden, true);

  matchRows(rows, [], selected);
  assert.equal(rows[0].element.hidden, false);
  assert.deepEqual(
    rows[0].commands.map((command) => command.hidden),
    [false, true, false, true],
  );

  selected.host.clear();
  assert.equal(matchRows(rows, [], selected).get("visible"), 5);
  assert.ok(rows.every((row) => row.commands.every((command) => !command.hidden)));
});
