import fs from "node:fs";
import path from "node:path";
import { unzipSync } from "fflate";
import { hashBytes } from "./canonical-json.mjs";
import { comparePosixPaths } from "./projection-tree.mjs";
import {
  createDirectoryArchive,
  createStandaloneArchive,
  STANDALONE_TARGET,
} from "./projection-archives.mjs";
import { PORTABLE_TARGET, syncPortableProjection } from "./plugin-projections.mjs";
import { loadValidatedBundle } from "./bundle-contract.mjs";
import { LISTING_PATH } from "./openai-listing.mjs";
import { OPENAI_EPHEMERAL_PROJECTION_PATH, withOpenAiStage } from "./openai-projection.mjs";
import { SOURCE_TREE_INPUTS } from "./release-input-digest.mjs";
import { pluginIdentity } from "./release-descriptor.mjs";
import { withClaudeStage } from "./claude-projection.mjs";
import { copyTrackedPrefixes } from "./git-source-files.mjs";
import { hash, projectionHash } from "./release-reproducibility-evidence.mjs";

const skillPayload = (archive) => {
  const entries = unzipSync(fs.readFileSync(archive.output));

  const paths = Object.keys(entries).filter(
    (name) => name.startsWith("skills/") && !name.endsWith("/"),
  );

  if (paths.length === 0) {
    throw new Error("OpenAI archive has no bundled skills");
  }

  return paths.toSorted(comparePosixPaths).map((name) => [name, hashBytes(entries[name])]);
};

const copyInputs = function copyInputs(targetRoot, repositoryRoot) {
  copyTrackedPrefixes({
    gitRoot: repositoryRoot,
    sourceRoot: repositoryRoot,
    targetRoot,
    prefixes: [...SOURCE_TREE_INPUTS, path.posix.dirname(LISTING_PATH)],
  });
};

const buildOpenAiArchives = (root, repositoryRoot) => {
  const identity = pluginIdentity(root);
  const expectedProfiles = ["existing-skills-only", "new-remote"];

  if (
    JSON.stringify(identity.openaiProfiles.map((profile) => profile.profile)) !==
    JSON.stringify(expectedProfiles)
  ) {
    throw new Error("release must select both expected OpenAI profiles in order");
  }

  const openAi = Object.fromEntries(
    identity.openaiProfiles.map((profile) => [
      profile.profile,
      withOpenAiStage(
        root,
        (staged) => ({
          archive: createDirectoryArchive({
            sourceRoot: staged.stage,
            output: path.join(root, profile.archive),
            archiveRoot: "",
          }),
          projection: {
            path: OPENAI_EPHEMERAL_PROJECTION_PATH,
            projectionSha256: projectionHash(staged.stage),
            sourceManifestSha256: hash(path.join(staged.stage, "SOURCE-MANIFEST.json")),
            pluginManifestSha256: hash(path.join(staged.stage, ".codex-plugin", "plugin.json")),
          },
        }),
        { gitRoot: repositoryRoot, profile: profile.profile },
      ),
    ]),
  );

  if (
    JSON.stringify(skillPayload(openAi["existing-skills-only"].archive)) !==
    JSON.stringify(skillPayload(openAi["new-remote"].archive))
  ) {
    throw new Error("OpenAI profiles do not contain identical canonical skill files");
  }

  if (fs.existsSync(path.join(root, "adapters"))) {
    throw new Error("isolated OpenAI packaging must not create adapters/");
  }

  return openAi;
};

export const buildIsolated = function buildIsolated(root, repositoryRoot) {
  copyInputs(root, repositoryRoot);
  syncPortableProjection({ root, gitRoot: repositoryRoot, dependencyRoot: repositoryRoot });
  const openAi = buildOpenAiArchives(root, repositoryRoot);

  const portableArchive = createDirectoryArchive({
    sourceRoot: path.join(root, PORTABLE_TARGET),
    output: path.join(root, "portable.zip"),
    archiveRoot: "",
  });

  const bundle = loadValidatedBundle(root);

  const archives = {
    "portable.zip": portableArchive,
    "openai-skills-only.zip": openAi["existing-skills-only"].archive,
    "openai-tools.zip": openAi["new-remote"].archive,
    "claude.zip": withClaudeStage(
      root,
      ({ stage }) =>
        createDirectoryArchive({
          sourceRoot: stage,
          output: path.join(root, "claude.zip"),
        }),
      { gitRoot: repositoryRoot },
    ),
  };

  const standaloneRoot = path.join(root, STANDALONE_TARGET);
  fs.mkdirSync(standaloneRoot, { recursive: true, mode: 0o755 });

  for (const entry of bundle.skills) {
    archives[`skills/${entry.name}.zip`] = createStandaloneArchive({
      root,
      gitRoot: repositoryRoot,
      entry,
      output: path.join(standaloneRoot, `${entry.name}.zip`),
    });
  }

  return {
    root,
    archives,
    openAiProjection: openAi["new-remote"].projection,
    skillsOnlyProjection: openAi["existing-skills-only"].projection,
  };
};

export const compareArchiveBuilds = (first, second) => {
  const names = [...new Set([...Object.keys(first), ...Object.keys(second)])].toSorted(
    comparePosixPaths,
  );

  const differences = [];
  const checksums = {};

  for (const name of names) {
    const firstPath = first[name].output;
    const secondPath = second[name].output;
    const firstHash = hash(firstPath);
    const secondHash = hash(secondPath);
    checksums[name] = firstHash;

    if (firstHash !== secondHash) {
      differences.push(`${name}: ${firstHash} != ${secondHash}`);
    }
  }

  return { checksums, differences };
};
