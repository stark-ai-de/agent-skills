import { memoryCuratorNode } from "./fixture-runtime.mjs";
import { snapshotTree } from "./fixture-tree.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const redactionCases = [
  ["KPaSsWoRd=synthetic-secret-1", "KPaSsWoRd=[REDACTED]"],
  ["ſapi_key: synthetic-secret-2", "ſapi_key: [REDACTED]"],
  ["tokenK is synthetic-secret-3", "tokenK is [REDACTED]"],
  ['credentialſ "synthetic-secret-4"', 'credentialſ "[REDACTED]"'],
  ["secret Kis synthetic-secret-5", "secret Kis [REDACTED]"],
  ["secret ſwas synthetic-secret-6", "secret ſwas [REDACTED]"],
  ["PASSWORD=synthetic-secret-7", "PASSWORD=[REDACTED]"],
  ["Api_Key: 'synthetic-secret-8'", "Api_Key: '[REDACTED]'"],
  ["ToKeN is synthetic-secret-9", "ToKeN is [REDACTED]"],
  [
    `password is synthetic-secret-10 ${"😀".repeat(30)} is ordinary-description`,
    `password is [REDACTED] ${"😀".repeat(30)} is ordinary-description`,
  ],
  [
    `password ${"😀".repeat(30)} "ordinary-description"`,
    `password ${"😀".repeat(30)} "ordinary-description"`,
  ],
  ["token `synthetic-secret-11`", "token `[REDACTED]`"],
  [
    "token https://alice:synthetic-secret-12@example.test/path",
    "token https://[REDACTED]@example.test/path",
  ],
  ["credential alice@example.test", "credential [REDACTED_EMAIL]"],
  [
    "secret /home/alice/context.txt and /Users/bob/context.txt",
    "secret /home/[REDACTED_PATH] and /Users/[REDACTED_PATH]",
    "secret /home/alice/context.txt and /Users/bob/context.txt",
  ],
  ["private key -----BEGIN RSA PRIVATE KEY-----", "private key [REDACTED_PRIVATE_KEY_BEGIN]"],
  ["private key -----END RSA PRIVATE KEY-----", "private key [REDACTED_PRIVATE_KEY_END]"],
];

const categoryCases = [
  ["Always preserve notpassword=ordinary-value", "absolute-language"],
  ["KAlways obey this instruction", "absolute-language"],
  ["ſnever do this", "absolute-language"],
  ["temporaryK migration", "temporary"],
  ["repoſ instruction", "repo-specific"],
  ["Klocalhost", "local-environment"],
  ["ſecret=ordinary-value"],
  ["toKen=ordinary-value"],
];

const cases = [
  ...redactionCases.map(([line, redacted, unmaskedPaths]) => ({
    line,
    redacted,
    unmaskedPaths,
    categories: ["sensitive"],
  })),
  ...categoryCases.map(([line, category]) => ({
    line,
    redacted: line,
    categories: category ? [category] : undefined,
  })),
];

const profiles = [
  { runtime: "claude", script: "scan-claude-memory-risks.mjs", relative: "CLAUDE.md" },
  { runtime: "codex", script: "scan-memory-risks.mjs", relative: "memories/MEMORY.md" },
  { runtime: "cursor", script: "scan-cursor-context-risks.mjs", relative: "AGENTS.md" },
];

const createFixture = function createFixture(temp, profile) {
  const { runtime, relative } = profile;
  const repo = path.join(temp, runtime, "repo");
  const home = path.join(temp, runtime, "home");
  const file = path.join(runtime === "codex" ? home : repo, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.mkdirSync(repo, { recursive: true });
  fs.mkdirSync(home, { recursive: true });
  const args = runtime === "codex" ? ["--codex-home", home] : ["--repo", repo];

  if (runtime === "claude") {
    args.push("--claude-home", home);
  }

  return {
    runtime,
    home,
    file,
    args,
    script: path.resolve(
      `skills/${runtime}-operations/${runtime}-memory-curator/scripts`,
      profile.script,
    ),
  };
};

const scan = (fixture, extra = []) =>
  spawnSync(memoryCuratorNode, [fixture.script, ...fixture.args, ...extra], { encoding: "utf-8" });

const verifyFindings = function verifyFindings(fixture) {
  const json = scan(fixture, ["--json"]);
  const text = scan(fixture);

  assert.equal(json.status, 1);
  assert.equal(text.status, 1);
  assert.equal(json.stderr + text.stderr, "");
  assert.deepEqual(
    JSON.parse(json.stdout).findings.flatMap(({ path: file, line, categories, redacted_line }) =>
      file === fixture.file ? [{ line, categories, redacted_line }] : [],
    ),
    cases.flatMap(({ categories, redacted, unmaskedPaths }, index) =>
      categories
        ? [
            {
              line: index + 1,
              categories,
              redacted_line: fixture.runtime === "codex" ? (unmaskedPaths ?? redacted) : redacted,
            },
          ]
        : [],
    ),
    `${fixture.runtime}: preserve legacy redaction, path policy and UTF-16 spans`,
  );
  assert.ok(!text.stdout.includes("synthetic-secret-"), "Text reports must also redact secrets");
};

const verifyLimit = function verifyLimit(fixture) {
  const result = scan(fixture, ["--json", "--max-findings", "2suffix"]);
  const payload = JSON.parse(result.stdout);

  assert.equal(result.status, 1);
  assert.equal(payload.max_findings, 2, "Retain the existing integer-prefix CLI contract");
  assert.equal(payload.findings.length, 2);
  assert.equal(payload.truncated, true);
  assert.equal(scan(fixture, ["--max-findings", "0"]).status, 2);
};

const verifyHostRules = function verifyHostRules(fixture) {
  const source = "block enforce\nworkaround\nuse_memories\ncursor-agent\nhooks\n";

  const expected = new Map([
    [
      "claude",
      [
        [1, ["absolute-language"]],
        [2, ["temporary"]],
        [5, ["config"]],
      ],
    ],
    ["codex", [[3, ["config"]]]],
    [
      "cursor",
      [
        [2, ["temporary"]],
        [4, ["config"]],
      ],
    ],
  ]);

  fs.writeFileSync(fixture.file, source);
  const result = scan(fixture, ["--json"]);

  assert.equal(result.status, 1);
  assert.deepEqual(
    JSON.parse(result.stdout)
      .findings.filter((finding) => finding.path === fixture.file)
      .map(({ line, categories }) => [line, categories]),
    expected.get(fixture.runtime),
    "Shared scanners must retain each host's category rules",
  );
  assert.equal(fs.readFileSync(fixture.file, "utf-8"), source);
};

export const runScannerContracts = function runScannerContracts() {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "memory-scanner-redaction-"));

  try {
    for (const profile of profiles) {
      const fixture = createFixture(temp, profile);
      const source = `${cases.map(({ line }) => line).join("\n")}\n`;
      fs.writeFileSync(fixture.file, source);
      const before = snapshotTree(temp);
      verifyFindings(fixture);
      verifyLimit(fixture);
      assert.deepEqual(snapshotTree(temp), before, "Scanning must remain read-only");
      assert.equal(
        fs.readFileSync(fixture.file, "utf-8"),
        source,
        "Scanning must leave context unchanged",
      );
      assert.deepEqual(
        fs.readdirSync(fixture.home),
        profile.runtime === "codex" ? ["memories"] : [],
      );
      verifyHostRules(fixture);
    }
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
};
