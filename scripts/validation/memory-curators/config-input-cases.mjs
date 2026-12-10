import { memoryCuratorNode } from "./fixture-runtime.mjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

export const verifyConfigInputCases = function verifyConfigInputCases(
  script,
  { fail, writeFixture },
) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "memory-config-discovery-"));

  try {
    const missing = spawnSync(memoryCuratorNode, [script, "--codex-home", temp, "--json"], {
      encoding: "utf-8",
    });

    if (missing.status !== 0 || JSON.parse(missing.stdout).status !== "missing") {
      fail("Codex locator: missing config must remain explicit");
    }

    writeFixture(
      path.join(temp, "config.toml"),
      '"features"."memories" = true\n["memories"]\n"use_memories" = false\n',
    );

    const quoted = spawnSync(memoryCuratorNode, [script, "--codex-home", temp, "--json"], {
      encoding: "utf-8",
    });

    const quotedPayload = JSON.parse(quoted.stdout);

    if (
      quoted.status !== 0 ||
      quotedPayload.candidates.length !== 3 ||
      !quotedPayload.candidates[2].signals.includes("use_memories")
    ) {
      fail("Codex locator: quoted and dotted configuration must be discoverable");
    }

    fs.unlinkSync(path.join(temp, "config.toml"));
    fs.mkdirSync(path.join(temp, "config.toml"));

    const unreadable = spawnSync(memoryCuratorNode, [script, "--codex-home", temp, "--json"], {
      encoding: "utf-8",
    });

    if (unreadable.status !== 2 || unreadable.stderr.includes(temp)) {
      fail("Codex locator: unreadable input must fail without path leakage");
    }
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
};

const verifyDiscoveredCandidates = function verifyDiscoveredCandidates(payload, source, fail) {
  for (const [lineText, signal] of [
    ["[features]", "features"],
    ["[memories]", "memories"],
    ["use_memories = false", "use_memories"],
    ['[profiles."synthetic-private-profile"]', "profiles"],
    ["memories.use_memories = true", "use_memories"],
  ]) {
    const line = source.split(/\r?\n/u).indexOf(lineText) + 1;

    if (
      line <= 220 ||
      !payload.candidates?.some(
        (candidate) => candidate.line === line && candidate.signals.includes(signal),
      )
    ) {
      fail(`Codex locator: missing complete-document discovery for ${signal} beyond line 220`);
    }
  }

  if (payload.lines_scanned !== source.split(/\r?\n/u).length) {
    fail("Codex locator: truncated scan");
  }
};

const verifyConfigScope = function verifyConfigScope(curator, { read, fail }) {
  const skill = read(path.join(curator.dir, "SKILL.md"));

  if (
    !skill.includes("then inspect the requested `memories` surfaces") ||
    !skill.includes(
      "Inspect `config.toml` only when configuration is requested or needed to resolve an in-scope conflict",
    )
  ) {
    fail(
      `${path.join(curator.dir, "SKILL.md")}: Codex config inspection must stay within requested scope`,
    );
  }
};

const verifyConfigGuidance = function verifyConfigGuidance(curator, { read, fail }) {
  const guidance = read(path.join(curator.dir, "references", "config-modes.md"));

  if (
    !guidance.includes("entire document") ||
    !guidance.includes("not parse TOML") ||
    guidance.includes("1,220p")
  ) {
    fail(
      "Codex config guidance: must locate the complete document and preserve interpretation uncertainty",
    );
  }

  read(path.join("skill-evals", curator.name, "cases", "late-config-discovery.md"));
};

const verifyDiscoveryPrivacy = function verifyDiscoveryPrivacy({
  result,
  fixture,
  before,
  snapshotTree,
  fail,
}) {
  const output = result.stdout + result.stderr;

  for (const sensitive of [
    "synthetic-never-print-early",
    "synthetic-never-print-late",
    "synthetic-private-profile",
    fixture,
  ]) {
    if (output.includes(sensitive)) {
      fail("Codex locator: source values, profile names, and paths must not be emitted");
    }
  }

  if (JSON.stringify(before) !== JSON.stringify(snapshotTree(fixture))) {
    fail("Codex locator: must be read-only");
  }
};

export const runConfigDiscoveryContract = function runConfigDiscoveryContract(curator, context) {
  const { root, fail, read, snapshotTree, writeFixture } = context;
  verifyConfigScope(curator, { read, fail });

  const script = path.join(root, curator.dir, "scripts", "locate-memory-config.mjs");
  const fixture = path.join(root, "skill-evals", curator.name, "fixtures", "late-config");
  const before = snapshotTree(fixture);
  const source = fs.readFileSync(path.join(fixture, "config.toml"), "utf-8");

  const result = spawnSync(memoryCuratorNode, [script, "--codex-home", fixture, "--json"], {
    encoding: "utf-8",
  });

  let payload;

  try {
    payload = JSON.parse(result.stdout);
  } catch {
    fail("Codex locator: expected valid JSON");

    return;
  }

  if (
    result.status !== 0 ||
    payload.status !== "scanned" ||
    payload.interpretation !== "candidate-locations-only"
  ) {
    fail(
      "Codex locator: complete discovery must remain distinct from effective configuration proof",
    );
  }

  verifyDiscoveredCandidates(payload, source, fail);

  verifyDiscoveryPrivacy({ result, fixture, before, snapshotTree, fail });

  verifyConfigInputCases(script, { fail, writeFixture });
  verifyConfigGuidance(curator, { read, fail });
};
