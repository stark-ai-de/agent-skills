import { memoryCuratorNode } from "./fixture-runtime.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { categoriesFor } from "../../../skills/claude-operations/claude-memory-curator/scripts/lib/shared/common/scan-risk-lines.mjs";

const checkScannerOutput = function checkScannerOutput(root, temp, testCase) {
  const file = path.join(temp, testCase.file);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, "Always inspect this synthetic test branch.\n".repeat(1000));

  const [json, text] = [["--json"], []].map((flags) =>
    spawnSync(
      memoryCuratorNode,
      [path.join(root, testCase.script), ...testCase.args, "--max-findings", "5000", ...flags],
      { encoding: "utf-8", maxBuffer: 2 * 1024 * 1024 },
    ),
  );

  assert.equal(json.status, 1, `${testCase.name} JSON scanner status`);
  assert.ok(Buffer.byteLength(json.stdout) > 65_536, `${testCase.name} JSON output size`);
  const report = JSON.parse(json.stdout);
  const findings = report.findings.filter((finding) => finding.path === file);
  assert.equal(findings.length, 1000, `${testCase.name} JSON finding count`);
  assert.equal(text.status, 1, `${testCase.name} text scanner status`);
  assert.ok(Buffer.byteLength(text.stdout) > 65_536, `${testCase.name} text output size`);
  assert.ok(text.stdout.includes(testCase.lastId), `${testCase.name} last text finding`);
};

const checkMalformedClaudeSettings = (root, temp, claude) => {
  const settings = path.join(temp, "claude-repo/.claude/settings.json");
  fs.mkdirSync(path.dirname(settings), { recursive: true });
  fs.writeFileSync(settings, JSON.stringify({ autoMemoryDirectory: { toString: "invalid" } }));

  const malformed = spawnSync(
    memoryCuratorNode,
    [path.join(root, claude.script), ...claude.args, "--json", "--max-findings", "1"],
    { encoding: "utf-8" },
  );

  assert.equal(malformed.status, 1, malformed.stderr);
  assert.ok(Array.isArray(JSON.parse(malformed.stdout).findings));
};

export const verifyScannerOutput = function verifyScannerOutput(root) {
  assert.deepEqual(categoriesFor("ſecret=sample", "claude"), []);
  assert.deepEqual(categoriesFor("toKen=sample", "claude"), []);
  assert.deepEqual(categoriesFor("KSECRETſ", "claude"), ["sensitive"]);
  assert.deepEqual(categoriesFor("İALWAYSé", "claude"), ["absolute-language"]);

  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "memory-scanner-output-"));

  const cases = [
    {
      name: "Codex",
      script: "skills/codex-operations/codex-memory-curator/scripts/scan-memory-risks.mjs",
      file: "codex/memories/MEMORY.md",
      args: ["--codex-home", path.join(temp, "codex")],
      lastId: "R-1000",
    },
    {
      name: "Claude",
      script: "skills/claude-operations/claude-memory-curator/scripts/scan-claude-memory-risks.mjs",
      file: "claude-repo/CLAUDE.md",
      args: [
        "--repo",
        path.join(temp, "claude-repo"),
        "--claude-home",
        path.join(temp, "claude-home"),
      ],
      lastId: "C-1000",
    },
    {
      name: "Cursor",
      script:
        "skills/cursor-operations/cursor-memory-curator/scripts/scan-cursor-context-risks.mjs",
      file: "cursor-repo/.cursor/rules/test.mdc",
      args: ["--repo", path.join(temp, "cursor-repo")],
      lastId: "C-1000",
    },
  ];

  try {
    for (const testCase of cases) {
      checkScannerOutput(root, temp, testCase);
    }

    checkMalformedClaudeSettings(
      root,
      temp,
      cases.find((testCase) => testCase.name === "Claude"),
    );
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
};

export const verifyClaudeCandidateScan = function verifyClaudeCandidateScan({
  root,
  curator,
  repo,
  home,
  ancestorAgents,
  fail,
}) {
  const scan = spawnSync(
    memoryCuratorNode,
    [
      path.join(root, curator.dir, "scripts", "scan-claude-memory-risks.mjs"),
      "--repo",
      repo,
      "--claude-home",
      home,
      "--json",
    ],
    { encoding: "utf-8" },
  );

  const scanPayload = JSON.parse(scan.stdout);

  if (
    scan.status !== 1 ||
    !scanPayload.findings.some(
      (finding) =>
        finding.surface === "claude-agents-md-candidate" && finding.path === ancestorAgents,
    ) ||
    !scanPayload.findings.some(
      (finding) =>
        finding.surface === "claude-project-rule" &&
        finding.path === path.join(repo, "packages/sample/.claude/rules/testing.md"),
    )
  ) {
    fail(
      "Claude scanner: requested AGENTS candidate content must be included as unverified candidate evidence",
    );
  }
};
