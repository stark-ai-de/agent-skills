import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import { unzipSync } from "fflate";

import { canonicalJson, hashBytes } from "../lib/canonical-json.mjs";
import { loadValidatedBundle } from "../lib/bundle-contract.mjs";
import { validateOpenAiListing } from "../lib/openai-contract.mjs";
import { comparePosixPaths, isGeneratedCachePath } from "../lib/projection-tree.mjs";
import { listTrackedSourceFiles } from "../lib/git-source-files.mjs";
import { archivedImageErrors, openAiImageFiles } from "../lib/openai-images.mjs";
import { openAiManifestFromListing } from "../lib/openai-projection-manifest.mjs";
import { readOpenAiListing } from "../lib/openai-listing.mjs";
import { listingForProfile, openAiProfile, profilePackageFiles } from "../lib/openai-profiles.mjs";
import { inspectZipStoreV1 } from "../lib/reproducible-archive.mjs";
import { assertNoPathCollisions } from "../lib/archive-paths.mjs";

import {
  inspectZipCentralDirectory,
  validateArchivePath,
} from "../lib/submission-zip-directory.mjs";

const parseArgs = function parseArgs(argv) {
  const profileIndex = argv.indexOf("--profile");
  const profile = profileIndex === -1 ? undefined : argv[profileIndex + 1];

  if (profileIndex !== -1 && (!profile || profile.startsWith("--"))) {
    throw new Error("--profile requires a profile id");
  }

  const rootIndex = argv.indexOf("--root");
  const archiveIndex = argv.indexOf("--archive");
  const root = rootIndex === -1 ? process.cwd() : path.resolve(argv[rootIndex + 1]);

  return {
    root,
    profile,
    archive:
      archiveIndex === -1
        ? path.join(root, openAiProfile(root, profile).archive)
        : path.resolve(argv[archiveIndex + 1]),
  };
};

const MAX_COMPRESSED_BYTES = 100 * 1024 * 1024;
const MAX_UNCOMPRESSED_BYTES = 512 * 1024 * 1024;
const MAX_ENTRY_UNCOMPRESSED_BYTES = 100 * 1024 * 1024;
const MAX_ENTRIES = 5000;

try {
  const { root, archive: archivePath, profile } = parseArgs(process.argv.slice(2));
  const listingValidation = validateOpenAiListing(root);
  const bundle = loadValidatedBundle(root);

  const listing = listingForProfile(
    root,
    listingValidation.listing ?? readOpenAiListing(root),
    profile,
  );

  const extra = profilePackageFiles(root, listing.submissionProfile);
  const errors = [...listingValidation.errors];
  const archiveBytes = fs.readFileSync(archivePath);

  if (archiveBytes.length > MAX_COMPRESSED_BYTES) {
    errors.push("OpenAI submission archive exceeds 100 MB compressed");
  }

  try {
    inspectZipStoreV1(archiveBytes);
  } catch (error) {
    errors.push(`[REP-001] ${error.message}`);
  }

  const zipEntries = inspectZipCentralDirectory(archiveBytes);

  if (zipEntries.length > MAX_ENTRIES) {
    errors.push("OpenAI submission archive exceeds 5,000 entries");
  }

  const seenNames = new Map();

  for (const entry of zipEntries) {
    if (!entry.isRegularFile && !entry.isDirectory) {
      errors.push(`OpenAI submission archive contains unsupported entry ${entry.name}`);
    }

    const pathError = validateArchivePath(entry.name);

    if (pathError) {
      errors.push(`OpenAI submission archive path ${entry.name} ${pathError}`);
    }

    const normalized = path.posix.normalize(entry.name);
    const previous = seenNames.get(normalized);

    if (previous) {
      errors.push(
        `OpenAI submission archive contains a normalization collision: ${previous} and ${entry.name}`,
      );
    } else {
      seenNames.set(normalized, entry.name);
    }

    if (entry.uncompressedSize > MAX_ENTRY_UNCOMPRESSED_BYTES) {
      errors.push(`OpenAI submission archive entry exceeds 100 MiB: ${entry.name}`);
    }
  }

  const centralUncompressedBytes = zipEntries.reduce(
    (total, entry) => total + entry.uncompressedSize,
    0,
  );

  if (centralUncompressedBytes > MAX_UNCOMPRESSED_BYTES) {
    errors.push("OpenAI submission archive exceeds 512 MiB extracted");
  }

  const files = unzipSync(archiveBytes);

  const names = zipEntries
    .filter((entry) => !entry.isDirectory)
    .map((entry) => entry.name)
    .toSorted(comparePosixPaths);

  try {
    assertNoPathCollisions(names);
  } catch (error) {
    errors.push(`[REP-001] ${error.message}`);
  }

  const uncompressedBytes = names.reduce((total, name) => total + (files[name]?.length ?? 0), 0);

  if (uncompressedBytes > MAX_UNCOMPRESSED_BYTES) {
    errors.push("OpenAI submission archive exceeds 512 MiB extracted");
  }

  for (const name of names) {
    if (!Object.hasOwn(files, name)) {
      errors.push(`OpenAI submission archive entry could not be extracted: ${name}`);
    }
  }

  for (const entry of zipEntries) {
    if (
      !entry.isDirectory &&
      Object.hasOwn(files, entry.name) &&
      files[entry.name].length !== entry.uncompressedSize
    ) {
      errors.push(`OpenAI submission archive size metadata is wrong: ${entry.name}`);
    }
  }

  const imageFiles = openAiImageFiles(listing);

  const expectedFiles = new Set([
    ".codex-plugin/plugin.json",
    ...imageFiles.map(({ name }) => `assets/${name}`),
    ...extra.map((file) => file.path),
    "LICENSE",
    "README.md",
    "SOURCE-MANIFEST.json",
  ]);

  const verifiedImages = listingValidation.errors.length === 0 ? imageFiles : [];
  errors.push(...archivedImageErrors(root, files, verifiedImages));

  for (const file of extra) {
    if (!files[file.path] || hashBytes(files[file.path]) !== hashBytes(Buffer.from(file.content))) {
      errors.push(`submission profile file mismatch: ${file.path}`);
    }
  }

  const skillFiles = bundle.skills.flatMap((entry) =>
    listTrackedSourceFiles(root, path.join(root, entry.source), entry.source)
      .filter((file) => !isGeneratedCachePath(file.relative))
      .map((file) => ({
        archiveName: `skills/${entry.name}/${file.relative}`,
        absolute: file.absolute,
      })),
  );

  for (const { archiveName } of skillFiles) {
    expectedFiles.add(archiveName);
  }

  const expectedDirectories = new Set();

  for (const file of expectedFiles) {
    const segments = file.split("/");

    for (let index = 1; index < segments.length; index += 1) {
      expectedDirectories.add(`${segments.slice(0, index).join("/")}/`);
    }
  }

  for (const entry of zipEntries) {
    if (entry.isDirectory && !expectedDirectories.has(entry.name)) {
      errors.push(`OpenAI submission archive contains unexpected directory ${entry.name}`);
    }
  }

  for (const expected of expectedFiles) {
    if (!Object.hasOwn(files, expected)) {
      errors.push(`OpenAI submission archive is missing ${expected}`);
    }
  }

  for (const name of names) {
    if (!expectedFiles.has(name)) {
      errors.push(`OpenAI submission archive contains unexpected file ${name}`);
    }
  }

  for (const name of names) {
    if (
      !extra.some((file) => file.path === name) &&
      !name.startsWith(".codex-plugin/") &&
      !name.startsWith("assets/") &&
      !name.startsWith("skills/") &&
      !["LICENSE", "README.md", "SOURCE-MANIFEST.json"].includes(name)
    ) {
      errors.push(`OpenAI submission archive contains unexpected root entry ${name}`);
    }
  }

  if (files[".codex-plugin/plugin.json"]) {
    const manifest = JSON.parse(Buffer.from(files[".codex-plugin/plugin.json"]).toString("utf-8"));

    if (canonicalJson(manifest) !== canonicalJson(openAiManifestFromListing(listing))) {
      errors.push("submitted plugin manifest does not match listing source");
    }
  }

  const expectedSkillRoots = new Set(bundle.skills.map((entry) => `skills/${entry.name}/`));

  const actualSkillRoots = new Set(
    names
      .filter((name) => name.startsWith("skills/"))
      .map((name) => `${name.split("/").slice(0, 2).join("/")}/`),
  );

  for (const expected of expectedSkillRoots) {
    if (!actualSkillRoots.has(expected)) {
      errors.push(`submission archive is missing ${expected}`);
    }
  }

  for (const actual of actualSkillRoots) {
    if (!expectedSkillRoots.has(actual)) {
      errors.push(`submission archive contains ${actual}`);
    }
  }

  for (const { archiveName, absolute } of skillFiles) {
    if (!files[archiveName]) {
      errors.push(`submission archive is missing ${archiveName}`);

      continue;
    }

    if (hashBytes(files[archiveName]) !== hashBytes(fs.readFileSync(absolute))) {
      errors.push(`submission archive changed ${archiveName}`);
    }
  }

  if (
    names.some(
      (name) =>
        (!extra.some((file) => file.path === name) && /\.(?:mcp|app)\.json$/u.test(name)) ||
        name.includes("hooks/"),
    )
  ) {
    errors.push("OpenAI submission archive contains a skills-only exclusion");
  }

  const combined = names.map((name) => Buffer.from(files[name]).toString("utf-8")).join("\n");

  if (
    /(?:\/home\/(?!<)[^/\s]+\/|\/Users\/(?!<)[^/\s]+\/|BEGIN (?:RSA|OPENSSH) PRIVATE KEY|ghp_|(?:^|[^A-Za-z0-9])sk-[A-Za-z0-9])/u.test(
      combined,
    )
  ) {
    errors.push("OpenAI submission archive contains a private path or token-like value");
  }

  if (errors.length > 0) {
    console.error("OpenAI submission validation errors:");

    for (const error of new Set(errors)) {
      console.error(`- ${error}`);
    }

    process.exitCode = 1;
  } else {
    console.log(
      `Validated OpenAI submission archive (${names.length} entries, ${archiveBytes.length} compressed bytes, SHA-256 ${hashBytes(archiveBytes)}).`,
    );
  }
} catch (error) {
  console.error(`OpenAI submission validation failed: ${error.message}`);
  process.exitCode = 1;
}
