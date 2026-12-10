import { memoryCuratorNode } from "./fixture-runtime.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { snapshotTree } from "./fixture-tree.mjs";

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
];

const curators = [
  {
    name: "Claude",
    script: "skills/claude-operations/claude-memory-curator/scripts/scan-claude-memory-risks.mjs",
    input: "claude-repo/CLAUDE.md",
    arguments: (root) => [
      "--repo",
      path.join(root, "claude-repo"),
      "--claude-home",
      path.join(root, "claude-home"),
    ],
  },
  {
    name: "Codex",
    script: "skills/codex-operations/codex-memory-curator/scripts/scan-memory-risks.mjs",
    input: "codex/memories/MEMORY.md",
    arguments: (root) => ["--codex-home", path.join(root, "codex")],
  },
  {
    name: "Cursor",
    script: "skills/cursor-operations/cursor-memory-curator/scripts/scan-cursor-context-risks.mjs",
    input: "cursor-repo/AGENTS.md",
    arguments: (root) => ["--repo", path.join(root, "cursor-repo")],
  },
];

const casesFor = (curator) => {
  const homePaths = "secret /home/alice/context.txt and /Users/bob/context.txt";

  return [
    ...redactionCases.map(([line, redacted]) => ({ line, redacted, categories: ["sensitive"] })),
    {
      line: homePaths,
      redacted:
        curator.name === "Codex"
          ? homePaths
          : "secret /home/[REDACTED_PATH] and /Users/[REDACTED_PATH]",
      categories: ["sensitive"],
    },
    ...categoryCases.map(([line, category]) => ({ line, redacted: line, categories: [category] })),
    { line: "ſecret=ordinary-value" },
    { line: "toKen=ordinary-value" },
  ];
};

const scan = (curator, root, extra = []) =>
  spawnSync(
    memoryCuratorNode,
    [path.resolve(curator.script), ...curator.arguments(root), ...extra],
    { encoding: "utf-8" },
  );

const verifyFindings = (curator, root, cases) => {
  const file = path.join(root, curator.input);
  const json = scan(curator, root, ["--json"]);
  const text = scan(curator, root);

  assert.equal(json.status, 1, `${curator.name} JSON scanner status`);
  assert.equal(text.status, 1, `${curator.name} text scanner status`);
  assert.equal(json.stderr + text.stderr, "", `${curator.name} scanner stderr`);
  assert.deepEqual(
    JSON.parse(json.stdout).findings.flatMap(({ path: input, line, categories, redacted_line }) =>
      input === file ? [{ line, categories, redacted_line }] : [],
    ),
    cases.flatMap(({ categories, redacted }, index) =>
      categories ? [{ line: index + 1, categories, redacted_line: redacted }] : [],
    ),
    `${curator.name} scanner must preserve legacy classification, redaction and UTF-16 spans`,
  );
  assert.ok(
    !text.stdout.includes("synthetic-secret-"),
    `${curator.name} text reports must also redact secrets`,
  );
};

const verifyCurator = (curator, root) => {
  const file = path.join(root, curator.input);
  const cases = casesFor(curator);

  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${cases.map(({ line }) => line).join("\n")}\n`);

  const before = snapshotTree(root);

  verifyFindings(curator, root, cases);
  assert.deepEqual(snapshotTree(root), before, `${curator.name} scanning must remain read-only`);
};

export const runMemoryScannerContract = () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "memory-scanner-redaction-"));

  try {
    fs.mkdirSync(path.join(temp, "claude-home"));

    for (const curator of curators) {
      verifyCurator(curator, temp);
    }
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
};
