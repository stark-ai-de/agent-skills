import { ok } from "node:assert/strict";
import { isReleaseEvidenceString } from "./release-validation-runs.mjs";
import fs from "node:fs";
import path from "node:path";
import { hashBytes } from "./canonical-json.mjs";

export const ARTIFACT_PATH = "vendor/ssh-manager/runtime";
const SOURCE_REPOSITORY = "https://github.com/stark-ai-de/ssh-manager";

const fail = (message) => {
  throw new Error(`SSH runtime artifact: ${message}`);
};

const required = [
  "mcp.mjs",
  "daemon.mjs",
  "cli.mjs",
  "BUILD-MANIFEST.json",
  "NOTICE.txt",
  "LICENSE",
  "viewer/index.html",
  "viewer/xterm.js",
  "viewer/xterm.css",
  "viewer/fit.js",
];

const collectArtifactFiles = function collectArtifactFiles(root) {
  const actual = new Map();
  let total = 0;

  const walk = function walk(absolute, prefix = "") {
    for (const entry of fs.readdirSync(absolute, { withFileTypes: true })) {
      const relative = prefix + entry.name;

      ok(/^[a-zA-Z0-9_./-]+$/u.test(relative), "SSH runtime artifact: unsafe path");
      ok(relative.length <= 256, "SSH runtime artifact: unsafe path");
      ok(
        !relative.split("/").some((part) => part === "." || part === ".."),
        "SSH runtime artifact: unsafe path",
      );

      const file = path.join(absolute, entry.name);
      const stat = fs.lstatSync(file);

      if (stat.isDirectory()) {
        walk(file, `${relative}/`);
      } else if (stat.isFile()) {
        ok(stat.size <= 24 * 1024 * 1024, "SSH runtime artifact: payload exceeds limits");
        total += stat.size;
        ok(total <= 64 * 1024 * 1024, "SSH runtime artifact: payload exceeds limits");
        ok(actual.size < 1000, "SSH runtime artifact: payload exceeds limits");

        actual.set(relative, fs.readFileSync(file));
      } else {
        fail("symlinks and special files are forbidden");
      }
    }
  };

  walk(root);

  return actual;
};

const validateProvenancePin = function validateProvenancePin(pin) {
  if (
    !pin ||
    !isReleaseEvidenceString(pin.version) ||
    !/^[0-9]+\.[0-9]+\.[0-9]+$/u.test(pin.version) ||
    pin.sourceRepository !== SOURCE_REPOSITORY ||
    !/^[a-f0-9]{40}$/u.test(pin.sourceCommit) ||
    !/^[a-f0-9]{64}$/u.test(pin.manifestSha256)
  ) {
    fail("invalid provenance pin");
  }
};

const readArtifactManifest = (actual, pin) => {
  const raw = actual.get("ARTIFACT-MANIFEST.json");

  if (!raw || raw.length > 512 * 1024 || hashBytes(raw) !== pin.manifestSha256) {
    fail("manifest digest mismatch");
  }

  const manifest = JSON.parse(raw);

  const expectedMetadata = {
    schemaVersion: 1,
    managementApiVersion: "v1",
    nodeMinimum: "24.18.0",
    runtimeVersion: pin.version,
    sourceRepository: pin.sourceRepository,
    sourceCommit: pin.sourceCommit,
  };

  if (
    Object.entries(expectedMetadata).some(([key, value]) => manifest[key] !== value) ||
    !Array.isArray(manifest.files)
  ) {
    fail("manifest metadata mismatch");
  }

  const inventory = [...actual.keys()]
    .filter((name) => name !== "ARTIFACT-MANIFEST.json")
    .toSorted();

  if (JSON.stringify(manifest.files.map((file) => file.path)) !== JSON.stringify(inventory)) {
    fail("payload inventory mismatch");
  }

  return manifest;
};

export const validateRuntimeArtifact = function validateRuntimeArtifact(directory, pin) {
  validateProvenancePin(pin);

  const root = path.resolve(directory);

  ok(fs.lstatSync(root).isDirectory(), "SSH runtime artifact: root must be a regular directory");

  const actual = collectArtifactFiles(root);
  const manifest = readArtifactManifest(actual, pin);

  for (const file of manifest.files) {
    const bytes = actual.get(file.path);

    if (file.size !== bytes.length || file.sha256 !== hashBytes(bytes)) {
      fail(`file digest mismatch: ${file.path}`);
    }
  }

  ok(
    required.every((name) => actual.has(name)),
    "SSH runtime artifact: required runtime file missing",
  );

  if (
    !actual.get("NOTICE.txt").length ||
    !actual.get("LICENSE").toString().includes("Apache License")
  ) {
    fail("license notices missing");
  }

  const buildRaw = actual.get("BUILD-MANIFEST.json");
  const build = JSON.parse(buildRaw);

  ok(
    hashBytes(buildRaw) === manifest.buildManifestSha256,
    "SSH runtime artifact: build provenance mismatch",
  );
  ok(build.nativeAddons === false, "SSH runtime artifact: build provenance mismatch");

  return { manifest, files: actual };
};

export const artifactEntry = function artifactEntry(root) {
  const source = JSON.parse(
    fs.readFileSync(path.join(root, "plugins/stark-ai-developer.source.json")),
  );

  const entry = source.mcp?.find((item) => item.name === "ssh-management");

  if (!entry || entry.source !== ARTIFACT_PATH) {
    fail("canonical artifact membership missing");
  }

  let directory = path.resolve(root);

  for (const component of ARTIFACT_PATH.split("/")) {
    directory = path.join(directory, component);

    ok(
      fs.lstatSync(directory).isDirectory(),
      "SSH runtime artifact: artifact ancestors must be regular directories",
    );
  }

  return { entry, directory };
};

export const runtimeArtifactFiles = function runtimeArtifactFiles(root) {
  const { entry, directory } = artifactEntry(root);
  const verified = validateRuntimeArtifact(directory, entry.artifact);

  return [...verified.files.keys()].toSorted().map((name) => `${ARTIFACT_PATH}/${name}`);
};

export const copyRuntimeArtifact = function copyRuntimeArtifact({ root, output }) {
  const { entry, directory } = artifactEntry(root);
  const verified = validateRuntimeArtifact(directory, entry.artifact);
  fs.mkdirSync(output, { recursive: true });

  for (const [relative, bytes] of verified.files) {
    const destination = path.join(output, relative);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(destination, bytes, { mode: 0o644 });
  }

  return verified;
};
