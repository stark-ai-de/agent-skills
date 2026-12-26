import { copyFixtureFiles } from "./lib/release-fixture-files.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { unzipSync } from "fflate";

import { archiveIdentityErrors } from "../lib/archive-identity.mjs";
import { hashBytes } from "../lib/canonical-json.mjs";
import { validateContractSnapshots } from "../lib/contract-snapshots.mjs";
import { validateClaudeProjection, withClaudeStage } from "../lib/claude-projection.mjs";
import { withOpenAiStage } from "../lib/openai-projection.mjs";
import { packageTreeHash } from "../lib/projection-manifests.mjs";
import { PORTABLE_TARGET, syncPortableProjection } from "../lib/plugin-projections.mjs";
import { validatePortableProjection } from "../lib/projection-portable-validation.mjs";
import { validatePortableMcpConfiguration } from "../lib/projection-portable-checks.mjs";
import {
  PLUGIN_SOURCE_PATH,
  PINNED_AGENT_PLUGINS_MCP_SCHEMA_PATH,
} from "../lib/release-descriptor-paths.mjs";

import { checkClaudeArchive } from "./mcp-projection-archive-cases.mjs";

const shard = process.argv[2] ?? "all";
const targetCases = [["portable", "claude"], ["portable"], ["claude"], [], null];
assert.ok(
  ["all", "portable", "other", "integrity"].includes(shard),
  `Unknown MCP projection shard: ${shard}`,
);
const selectedTargets = {
  all: targetCases,
  portable: targetCases.slice(0, 2),
  other: targetCases.slice(2),
  integrity: [],
}[shard];

const repositoryRoot = path.resolve(import.meta.dirname, "../..");
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "mcp-projection-contract-"));
const root = path.join(temporary, "source");
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf-8"));
const writeJson = (file, value) => fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

const run = function run(script, args) {
  return spawnSync(process.execPath, [path.join(repositoryRoot, script), ...args], {
    encoding: "utf-8",
  });
};

const assertPass = function assertPass(result) {
  assert.equal(result.status, 0, result.stderr || result.stdout);
};

try {
  assertPass(
    spawnSync(
      "git",
      [
        "clone",
        "--config",
        "core.longpaths=true",
        "--local",
        "--no-hardlinks",
        "--quiet",
        repositoryRoot,
        root,
      ],
      {
        encoding: "utf-8",
      },
    ),
  );
  // Overlay the current candidate contract, including a new schema before it is
  // committed. The user's index is never changed by this disposable fixture.

  copyFixtureFiles(repositoryRoot, root, [
    "plugin-sources/registry.json",
    PLUGIN_SOURCE_PATH,
    "plugin-sources/stark-ai-developer/source.schema.json",
    "package.json",
    "docs/listing/openai/stark-ai-developer.json",
    "docs/assets/chatgpt-plugin-badge.svg",
  ]);
  fs.cpSync(
    path.join(repositoryRoot, "plugin-sources/stark-ai-developer/assets"),
    path.join(root, "plugin-sources/stark-ai-developer/assets"),
    { recursive: true },
  );
  fs.cpSync(path.join(repositoryRoot, "scripts/vendor"), path.join(root, "scripts/vendor"), {
    recursive: true,
  });
  const original = readJson(path.join(root, PLUGIN_SOURCE_PATH));
  const [runtimeEntry] = original.mcp;
  const portable = path.join(root, PORTABLE_TARGET);
  fs.rmSync(portable, { recursive: true, force: true });

  for (const targets of selectedTargets) {
    const source = structuredClone(original);

    if (targets === null) {
      delete source.mcp;
    } else {
      source.mcp = targets.length ? [{ ...runtimeEntry, targets }] : [];
    }

    writeJson(path.join(root, PLUGIN_SOURCE_PATH), source);
    const hasPortable = targets?.includes("portable") ?? false;
    const hasClaude = targets?.includes("claude") ?? false;

    // Both supply-chain validation and Claude packaging must work before any
    // portable output exists, regardless of target membership.
    assert.equal(fs.existsSync(portable), false);
    assertPass(run("scripts/release/verify-supply-chain.mjs", ["--root", root]));
    const archive = path.join(temporary, "claude.zip");
    assertPass(
      run("scripts/plugin/package-claude-plugin.mjs", ["--root", root, "--output", archive]),
    );
    assertPass(
      run("scripts/plugin/validate-claude-plugin.mjs", ["--root", root, "--archive", archive]),
    );
    const files = unzipSync(fs.readFileSync(archive));
    assert.equal(Object.hasOwn(files, "runtime/mcp.mjs"), hasClaude);
    assert.equal(Object.hasOwn(files, ".mcp.json"), hasClaude);
    const manifest = JSON.parse(Buffer.from(files[".claude-plugin/plugin.json"]));
    assert.equal(Object.hasOwn(manifest, "mcpServers"), false);
    assert.equal(manifest.description.includes("SSH management"), hasClaude);
    const provenance = JSON.parse(Buffer.from(files["SOURCE-MANIFEST.json"]));
    assert.equal(provenance.mcp.length, Number(hasClaude));
    assert.equal(provenance.bundle.mcp.length, Number(hasClaude));
    assert.equal(provenance.archiveProfile, "zip-store-v1");
    assert.equal(provenance.treeHash, packageTreeHash(provenance.files));
    assert.deepEqual(
      provenance.files.map((entry) => entry.path).toSorted(),
      Object.keys(files)
        .filter((name) => name !== "SOURCE-MANIFEST.json")
        .toSorted(),
    );

    for (const file of provenance.files) {
      assert.equal(file.sha256, hashBytes(files[file.path]), file.path);
      assert.equal(file.byteLength, files[file.path].length, file.path);
      assert.ok(["0644", "0755"].includes(file.mode));
    }

    if (hasClaude) {
      const mcp = JSON.parse(Buffer.from(files[".mcp.json"]));
      assert.deepEqual(mcp, {
        mcpServers: {
          "ssh-management": {
            command: "node",
            args: [`\${CLAUDE_PLUGIN_ROOT}/runtime/mcp.mjs`],
          },
        },
      });
    }

    syncPortableProjection({ root });
    assert.deepEqual(validatePortableProjection({ root }).errors, []);
    assert.equal(fs.existsSync(path.join(portable, "runtime")), hasPortable);
    assert.equal(fs.existsSync(path.join(portable, "mcp.json")), hasPortable);
    withOpenAiStage(root, ({ stage, listing }) => {
      for (const forbidden of ["runtime", "mcp.json"]) {
        assert.equal(fs.existsSync(path.join(stage, forbidden)), false);
      }

      assert.deepEqual(readJson(path.join(stage, "SOURCE-MANIFEST.json")).bundle.mcp, []);
      const openai = readJson(path.join(stage, ".codex-plugin/plugin.json"));
      const hasMetadata = listing.submissionProfile.transport !== "none";
      assert.equal(Object.hasOwn(openai, "mcpServers"), hasMetadata);
      assert.equal(fs.existsSync(path.join(stage, ".mcp.json")), hasMetadata);

      if (hasMetadata) {
        assert.deepEqual(Object.keys(readJson(path.join(stage, ".mcp.json")).mcpServers), [
          "skill-metadata",
        ]);
      }
    });
    fs.rmSync(portable, { recursive: true, force: true });
  }

  if (shard === "all" || shard === "integrity") {
    writeJson(path.join(root, PLUGIN_SOURCE_PATH), original);
    syncPortableProjection({ root });
    const configPath = path.join(portable, "mcp.json");
    const configuration = readJson(configPath);

    const mutations = [
      (value) => {
        delete value.$schema;
      },
      (value) => {
        value.$schema = "https://example.invalid/schema";
      },
      (value) => {
        delete value.mcpServers;
      },
      (value) => {
        delete value.mcpServers["ssh-management"].type;
      },
      (value) => {
        value.mcpServers["ssh-management"].type = "http";
      },
      (value) => {
        value.mcpServers["ssh-management"].type = "sse";
      },
      (value) => {
        delete value.mcpServers["ssh-management"].command;
      },
    ];

    for (const mutate of mutations) {
      const invalid = structuredClone(configuration);
      mutate(invalid);
      assert.ok(
        validatePortableMcpConfiguration(root, invalid).length,
        "independent schema must reject invalid configuration",
      );
      writeJson(configPath, invalid);
      assert.ok(
        validatePortableProjection({ root }).errors.some((error) => error.startsWith("mcp.json")),
        "actual mcp.json must fail schema validation, independently of drift",
      );
    }

    writeJson(configPath, configuration);

    for (const kind of ["portable", "claude"]) {
      const checkRuntimeMutations = (stage) => {
        const validate = () =>
          kind === "portable"
            ? validatePortableProjection({ root }).errors
            : validateClaudeProjection({ root, targetRoot: stage }).errors;

        const runtime = path.join(stage, "runtime");
        const payload = path.join(runtime, "mcp.mjs");
        const bytes = fs.readFileSync(payload);

        for (const mutate of [
          () => fs.appendFileSync(payload, "\n// tampered\n"),
          () => fs.rmSync(payload),
          () => fs.writeFileSync(path.join(runtime, "unexpected.txt"), "extra"),
        ]) {
          mutate();
          assert.ok(validate().some((error) => /SSH runtime artifact/u.test(error)));
          fs.writeFileSync(payload, bytes);
          fs.rmSync(path.join(runtime, "unexpected.txt"), { force: true });
        }

        assert.deepEqual(validate(), []);
      };

      if (kind === "portable") {
        checkRuntimeMutations(portable);
      } else {
        withClaudeStage(root, ({ stage }) => checkRuntimeMutations(stage));
      }
    }

    checkClaudeArchive(root, temporary);

    assert.deepEqual(validateContractSnapshots(root), []);
    fs.appendFileSync(path.join(root, PINNED_AGENT_PLUGINS_MCP_SCHEMA_PATH), "\n");
    assert.ok(validateContractSnapshots(root).some((error) => /MCP schema checksum/u.test(error)));
    fs.rmSync(path.join(root, PINNED_AGENT_PLUGINS_MCP_SCHEMA_PATH));
    assert.ok(validateContractSnapshots(root).some((error) => /mcp.schema.json/u.test(error)));

    const reports = ["linux", "darwin", "win32"].map((platform) => ({
      os: platform,
      report: {
        os: platform,
        archiveProfile: "zip-store-v1",
        archives: Object.fromEntries(
          ["portable", "openai", "openaiSkillsOnly", "claude"].map((name) => [
            name,
            { sha256: "a".repeat(64), bytes: 100 },
          ]),
        ),
      },
    }));

    assert.deepEqual(archiveIdentityErrors(reports), []);
    const missingAll = structuredClone(reports);

    for (const item of missingAll) {
      delete item.report.archives.claude;
    }

    assert.ok(archiveIdentityErrors(missingAll).some((error) => /claude/u.test(error)));
    const missingOne = structuredClone(reports);
    delete missingOne[0].report.archives.claude;
    assert.ok(archiveIdentityErrors(missingOne).some((error) => /claude/u.test(error)));
    const divergent = structuredClone(reports);
    divergent[2].report.archives.claude.sha256 = "b".repeat(64);
    assert.ok(archiveIdentityErrors(divergent).some((error) => /claude/u.test(error)));
    assert.ok(archiveIdentityErrors(reports.slice(0, 2)).some((error) => /win32/u.test(error)));
    assert.ok(archiveIdentityErrors([]).length);
    console.log(
      "MCP schema, target matrix, Claude archive integrity/modes and platform identity contracts passed.",
    );
  }
} finally {
  fs.rmSync(temporary, { recursive: true, force: true });
}
