import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const cases = [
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
  ],
  ["private key -----BEGIN RSA PRIVATE KEY-----", "private key [REDACTED_PRIVATE_KEY_BEGIN]"],
  ["private key -----END RSA PRIVATE KEY-----", "private key [REDACTED_PRIVATE_KEY_END]"],
  ["Always preserve notpassword=ordinary-value", "Always preserve notpassword=ordinary-value"],
];

const scan = (repo, home, extra = []) =>
  spawnSync(
    process.execPath,
    [
      path.resolve(
        "skills/claude-operations/claude-memory-curator/scripts/scan-claude-memory-risks.mjs",
      ),
      "--repo",
      repo,
      "--claude-home",
      home,
      ...extra,
    ],
    { encoding: "utf-8" },
  );

const verifyFindings = (repo, home) => {
  const json = scan(repo, home, ["--json"]);
  const text = scan(repo, home);

  assert.equal(json.status, 1);
  assert.equal(text.status, 1);
  assert.equal(json.stderr + text.stderr, "");
  assert.deepEqual(
    JSON.parse(json.stdout).findings.flatMap(({ path: file, redacted_line }) =>
      file === path.join(repo, "CLAUDE.md") ? [redacted_line] : [],
    ),
    cases.map(([, redacted]) => redacted),
    "Claude scanner must preserve legacy redaction and UTF-16 span semantics",
  );
  assert.ok(!text.stdout.includes("synthetic-secret-"), "Text reports must also redact secrets");
};

export const runClaudeScannerContract = () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "claude-scanner-redaction-"));

  try {
    const repo = path.join(temp, "repo");
    const home = path.join(temp, "claude");
    const file = path.join(repo, "CLAUDE.md");
    const source = `${cases.map(([line]) => line).join("\n")}\n`;

    fs.mkdirSync(repo);
    fs.mkdirSync(home);
    fs.writeFileSync(file, source);
    verifyFindings(repo, home);
    assert.equal(fs.readFileSync(file, "utf-8"), source, "Scanning must leave context unchanged");
    assert.deepEqual(fs.readdirSync(home), [], "Scanning must not create Claude state");
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
};
