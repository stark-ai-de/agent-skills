import fs from "node:fs";
import path from "node:path";
import { canonicalJson } from "./canonical-json.mjs";
import { loadValidatedBundle } from "./bundle-contract.mjs";
import { assertNoUntrackedReleaseInputs } from "./git-index.mjs";
import { readOpenAiListing } from "./openai-listing.mjs";
import { pluginIdentity } from "./release-descriptor.mjs";
import { copyRuntimeArtifact } from "./ssh-runtime-artifact.mjs";
import { lstatOrNull } from "./projection-paths.mjs";
import { enumerateTree } from "./projection-tree.mjs";
import { manifestEntry } from "./projection-file-metadata.mjs";
import { copyPackageLicense, copyTree, writeGeneratedFile } from "./projection-file-writes.mjs";
import { buildSourceManifest, generatedReadme, portableManifest } from "./projection-manifests.mjs";

export const PORTABLE_MCP_SCHEMA = "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json";

export const writeSkillProjection = function writeSkillProjection({
  root,
  stage,
  entry,
  manifestFiles,
  gitRoot = root,
}) {
  assertNoUntrackedReleaseInputs(gitRoot, [entry.source]);
  const yamlPath = path.join(root, entry.source, "agents", "openai.yaml");
  const yamlStat = lstatOrNull(yamlPath);

  if (!yamlStat?.isFile() || yamlStat.isSymbolicLink()) {
    throw new Error(`[META-001] missing canonical agents/openai.yaml for ${entry.name}`);
  }

  copyTree(path.join(root, entry.source), path.join(stage, "skills", entry.name), manifestFiles, {
    gitRoot,
    gitPrefix: entry.source,
    manifestPrefix: `skills/${entry.name}`,
  });
};

const writeRuntimeFiles = function writeRuntimeFiles({ root, stage, manifestFiles }) {
  const runtimeRoot = path.join(stage, "runtime");
  copyRuntimeArtifact({ root, output: runtimeRoot });

  for (const entry of enumerateTree(runtimeRoot)) {
    const relative = `runtime/${entry.relative}`;
    const bytes = fs.readFileSync(entry.absolute);
    fs.chmodSync(entry.absolute, 0o644);
    manifestFiles.push(manifestEntry({ path: relative, bytes, mode: 0o644 }));
  }
};

const writePortableRuntime = function writePortableRuntime({ root, stage, bundle, manifestFiles }) {
  if (bundle.mcp?.some((entry) => entry.targets.includes("portable"))) {
    writeGeneratedFile(
      path.join(stage, "mcp.json"),
      canonicalJson({
        $schema: PORTABLE_MCP_SCHEMA,
        mcpServers: {
          "ssh-management": {
            type: "stdio",
            command: "node",
            args: [`\${PLUGIN_ROOT}/runtime/mcp.mjs`],
          },
        },
      }),
      manifestFiles,
      "mcp.json",
    );
    writeRuntimeFiles({ root, stage, manifestFiles });
  }
};

export const writePortableStage = function writePortableStage(
  root,
  stage,
  bundle,
  { gitRoot = root } = {},
) {
  assertNoUntrackedReleaseInputs(
    gitRoot,
    bundle.skills.map((entry) => entry.source),
  );
  const manifestFiles = [];
  const manifest = portableManifest(root);
  writeGeneratedFile(
    path.join(stage, "plugin.json"),
    canonicalJson(manifest),
    manifestFiles,
    "plugin.json",
  );

  for (const entry of bundle.skills) {
    copyTree(path.join(root, entry.source), path.join(stage, "skills", entry.name), manifestFiles, {
      gitRoot,
      gitPrefix: entry.source,
      manifestPrefix: `skills/${entry.name}`,
    });
  }

  writePortableRuntime({ root, stage, bundle, manifestFiles });

  copyPackageLicense({ root, stage, manifestFiles, gitRoot });
  writeGeneratedFile(
    path.join(stage, "README.md"),
    generatedReadme({ kind: "portable", bundle, root }),
    manifestFiles,
    "README.md",
  );
  writeGeneratedFile(
    path.join(stage, "SOURCE-MANIFEST.json"),
    canonicalJson(buildSourceManifest({ root, bundle, kind: "portable", manifestFiles })),
    manifestFiles,
    "SOURCE-MANIFEST.json",
  );
};

const writeClaudeRuntime = function writeClaudeRuntime({ root, stage, manifestFiles }) {
  writeRuntimeFiles({ root, stage, manifestFiles });
  writeGeneratedFile(
    path.join(stage, ".mcp.json"),
    canonicalJson({
      mcpServers: {
        "ssh-management": {
          command: "node",
          args: [`\${CLAUDE_PLUGIN_ROOT}/runtime/mcp.mjs`],
        },
      },
    }),
    manifestFiles,
    ".mcp.json",
  );
};

export const writeClaudeStage = function writeClaudeStage({
  root,
  stage,
  bundle = loadValidatedBundle(root),
  gitRoot = root,
}) {
  const identity = pluginIdentity(root);
  const selected = (bundle.mcp ?? []).filter((entry) => entry.targets.includes("claude"));
  const manifestFiles = [];

  for (const entry of bundle.skills) {
    writeSkillProjection({ root, stage, entry, manifestFiles, gitRoot });
  }

  copyPackageLicense({ root, stage, manifestFiles, gitRoot });

  if (selected.length) {
    writeClaudeRuntime({ root, stage, manifestFiles });
  }

  // Claude discovers the wrapped root .mcp.json automatically. A manifest path
  // would load it again using the different, bare server-map contract.

  writeGeneratedFile(
    path.join(stage, ".claude-plugin/plugin.json"),
    canonicalJson({
      name: identity.name,
      version: identity.version,
      description: selected.length
        ? "Reviewed developer skills and local SSH management MCP tools. SSH targets require explicit local credential, host-trust and capability setup."
        : readOpenAiListing(root).plugin.longDescription,
      skills: "./skills/",
    }),
    manifestFiles,
    ".claude-plugin/plugin.json",
  );
  writeGeneratedFile(
    path.join(stage, "SOURCE-MANIFEST.json"),
    canonicalJson({
      ...buildSourceManifest({ root, bundle, kind: "claude", manifestFiles }),
      mcp: selected,
    }),
    manifestFiles,
    "SOURCE-MANIFEST.json",
  );
};
