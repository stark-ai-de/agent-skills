import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { unzipSync } from "fflate";
import { canonicalJson, hashBytes } from "./canonical-json.mjs";
import { comparePosixPaths, enumerateTree } from "./projection-tree.mjs";
import { PORTABLE_TARGET } from "./plugin-projections.mjs";
import { loadValidatedBundle } from "./bundle-contract.mjs";
import { LISTING_PATH, readOpenAiListing } from "./openai-listing.mjs";
import { developerDescriptorPath } from "./plugin-source-reader.mjs";
import { pluginIdentity } from "./release-descriptor.mjs";
import { SOURCE_TREE_HASH_RECIPE } from "./release-input-digest.mjs";

export const hash = function hash(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
};

const archiveEntries = function archiveEntries(filePath) {
  return Object.keys(unzipSync(fs.readFileSync(filePath))).toSorted(comparePosixPaths);
};

const portableManifestHashes = function portableManifestHashes(root) {
  return {
    portableManifest: hash(path.join(root, PORTABLE_TARGET, "plugin.json")),
    portableSourceManifest: hash(path.join(root, PORTABLE_TARGET, "SOURCE-MANIFEST.json")),
  };
};

export const projectionHash = function projectionHash(root) {
  const files = enumerateTree(root, "", { excludeGeneratedCaches: true }).map(
    ({ relative, absolute, stat }) => ({
      path: relative,
      mode: (stat.mode % 0o1000).toString(8).padStart(4, "0"),
      sha256: hash(absolute),
    }),
  );

  return hashBytes(Buffer.from(canonicalJson(files)));
};

const describeArchives = (archives, checksums) =>
  Object.fromEntries(
    Object.entries(archives)
      .toSorted(([firstName], [secondName]) => comparePosixPaths(firstName, secondName))
      .map(([name, archive]) => [
        name,
        {
          bytes: archive.bytes,
          sha256: checksums[name],
          entries: archiveEntries(archive.output),
        },
      ]),
  );

const describeProjections = (firstBuild, generatedManifests) => {
  const releaseProfiles = pluginIdentity(firstBuild.root).openaiProfiles;
  const toolsProfile = releaseProfiles.find((profile) => profile.profile === "new-remote");

  const skillsOnlyProfile = releaseProfiles.find(
    (profile) => profile.profile === "existing-skills-only",
  );

  return {
    portable: {
      path: PORTABLE_TARGET,
      projectionSha256: projectionHash(path.join(firstBuild.root, PORTABLE_TARGET)),
      sourceManifestSha256: generatedManifests.portableSourceManifest,
      pluginManifestSha256: generatedManifests.portableManifest,
    },
    openai: {
      ...firstBuild.openAiProjection,
      profile: toolsProfile.profile,
      package: {
        name: toolsProfile.pluginId,
        version: toolsProfile.version,
      },
    },
    openaiSkillsOnly: {
      ...firstBuild.skillsOnlyProjection,
      profile: "existing-skills-only",
      package: {
        name: skillsOnlyProfile.pluginId,
        version: skillsOnlyProfile.version,
      },
    },
  };
};

export const buildEvidence = function buildEvidence(firstBuild, checksums, differences, identity) {
  const bundle = loadValidatedBundle(firstBuild.root);
  const listing = readOpenAiListing(firstBuild.root);

  const generatedManifests = {
    ...portableManifestHashes(firstBuild.root),
    openAiManifest: firstBuild.openAiProjection.pluginManifestSha256,
    openAiSourceManifest: firstBuild.openAiProjection.sourceManifestSha256,
  };

  const listingPath = path.join(firstBuild.root, LISTING_PATH);

  return {
    schemaVersion: 2,
    package: {
      name: listing.plugin.name,
      version: listing.plugin.version,
    },
    sourceCommit: identity.commit,
    releaseTag: identity.tag,
    sourceState: identity.state,
    sourceTreeSha256: identity.sourceTreeSha256,
    sourceTreeHashRecipe: SOURCE_TREE_HASH_RECIPE,
    source: {
      bundleSha256: hashBytes(Buffer.from(canonicalJson(bundle))),
      bundlePath: developerDescriptorPath(firstBuild.root),
    },
    projections: describeProjections(firstBuild, generatedManifests),
    manifests: {
      generated: generatedManifests,
      submitted: {
        openAiPluginManifestSha256: generatedManifests.openAiManifest,
      },
      portalNormalized: {
        status: "not_applicable",
      },
    },
    listing: {
      sourcePath: LISTING_PATH,
      sourceSha256: hash(listingPath),
    },
    archives: describeArchives(firstBuild.archives, checksums),
    reproducibility: {
      buildCount: 2,
      byteIdentical: differences.length === 0,
      archiveProfile: "zip-store-v1",
      sha256: checksums,
      differences,
    },
  };
};
