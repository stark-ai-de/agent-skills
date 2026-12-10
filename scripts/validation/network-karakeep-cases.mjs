import assert from "node:assert/strict";
import fs from "node:fs";
import { scanNetworkSource } from "../lib/network-endpoint-policy.mjs";

const source = (name) =>
  fs.readFileSync(
    new URL(
      `../../skills/engineering-workflows/karakeep-knowledge/scripts/knowledge/${name}.mjs`,
      import.meta.url,
    ),
    "utf-8",
  );

const originChanges = [
  ['["http:", "https:"]', '["ftp:"]'],
  ['["localhost", "127.0.0.1", "[::1]"]', '["unexpected.example"]'],
  ['u.pathname === "/"', "true"],
  ['["username", "password", "search", "hash"]', '["password", "search", "hash"]'],
  ['["username", "password", "search", "hash"]', '["username", "search", "hash"]'],
  ['["username", "password", "search", "hash"]', '["username", "password", "hash"]'],
  ['["username", "password", "search", "hash"]', '["username", "password", "search"]'],
  ["(part) => !u[part]", "(part) => true"],
];

const transportChanges = [
  ['"./connection-credentials.mjs"', '"./unreviewed.mjs"'],
  ['redirect: "manual"', 'redirect: "follow"'],
  ['!route.includes("..")', "true"],
  ["this.address = origin(auth.address)", "this.address = auth.address"],
  ['route.startsWith("/api/v1/")', 'route.startsWith("/")'],
  ["requestOptions(this.key, { method, body, signal: abort.signal })", "unsafeOptions"],
];

const readChanges = [
  ['"./karakeep.mjs"', '"./unreviewed.mjs"'],
  ["encodeURIComponent(cursor)", "cursor"],
  ["/api/v1/bookmarks?limit=100", "/api/v1/unreviewed?limit=100"],
  ["/content?format=markdown", "/unreviewed?format=markdown"],
];

const membershipChanges = [
  ['"./karakeep.mjs"', '"./unreviewed.mjs"'],
  ['operations.includes("membership")', "true"],
  ['operations.includes("tag")', "true"],
  ["await beforeWrite();", ""],
  ['method: "PUT"', 'method: "DELETE"'],
  ['method: "POST"', 'method: "DELETE"'],
  ["/api/v1/lists/", "/api/v1/unreviewed/"],
];

const networkOwners = ["karakeep", "bookmark-memberships", "bookmark-reads"];

const checkExtraCalls = ({ sources, related, root }) => {
  for (const [name, text] of Object.entries(sources)) {
    const label = `${root}/${name}`;
    assert.deepEqual(scanNetworkSource(text, label, related), [], label);

    for (const extra of [
      "fetch(destination)",
      "request(destination)",
      "https.request(destination)",
      "api.request(`/api/v1/users/me`)",
      'const endpoint = "https://unexpected.example";',
    ]) {
      assert.ok(scanNetworkSource(`${text}\n${extra}`, label, related).length);
    }
  }
};

const modifiedSources = function* modifiedSources(sources, owner, changes) {
  const name = `${owner}.mjs`;

  for (const [before, after] of changes) {
    const unsafe = sources[name].replace(before, after);
    assert.notEqual(unsafe, sources[name], before);

    yield { name, unsafe, before };
  }
};

const checkContextChanges = ({ sources, related, root }, owner, changes) => {
  for (const { name, unsafe, before } of modifiedSources(sources, owner, changes)) {
    const context = { ...related, [name]: unsafe };

    for (const target of new Set([owner, ...networkOwners])) {
      const file = `${target}.mjs`;
      const text = file === name ? unsafe : sources[file];
      assert.ok(scanNetworkSource(text, `${root}/${file}`, context).length, before);
    }
  }
};

const checkOperationChanges = ({ sources, related, root }, owner, changes) => {
  for (const { name, unsafe, before } of modifiedSources(sources, owner, changes)) {
    assert.ok(scanNetworkSource(unsafe, `${root}/${name}`, related).length, before);
  }
};

const checkOwners = ({ sources, related, root }) => {
  for (const name of networkOwners) {
    const label = `${root}/${name}.mjs`;
    const text = sources[`${name}.mjs`];
    assert.ok(scanNetworkSource(text, label).length, "missing sibling proof must fail");

    for (const other of [
      label.replace("karakeep-knowledge", "other-skill"),
      label.replace(/[^/]+$/u, "other.mjs"),
      label.replace(/^(?:canonical|portable)/u, "external"),
    ]) {
      assert.ok(scanNetworkSource(text, other, related).length, "exact owners only");
    }
  }
};

export const runKarakeepNetworkCases = () => {
  const sources = Object.fromEntries(
    ["connection-credentials", ...networkOwners].map((name) => [`${name}.mjs`, source(name)]),
  );

  const related = {
    "connection-credentials.mjs": sources["connection-credentials.mjs"],
    "karakeep.mjs": sources["karakeep.mjs"],
  };

  for (const prefix of ["canonical", "portable"]) {
    const context = { sources, related, root: `${prefix}/karakeep-knowledge/scripts/knowledge` };
    checkExtraCalls(context);
    checkContextChanges(context, "connection-credentials", originChanges);
    checkContextChanges(context, "karakeep", transportChanges);
    checkOperationChanges(context, "bookmark-reads", readChanges);
    checkOperationChanges(context, "bookmark-memberships", membershipChanges);
    checkOwners(context);
  }

  console.log("Karakeep split-client origin, operation and rejection fixtures passed.");
};
