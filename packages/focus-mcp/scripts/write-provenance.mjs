import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const bytes = await readFile(path.resolve(root, "dist/reader-1.0.0.html"));
const packageJson = JSON.parse(await readFile(path.resolve(root, "package.json"), "utf-8"));

const formatterPackage = JSON.parse(
  await readFile(path.resolve(root, "../bionic-reading/package.json"), "utf-8"),
);

const distRoot = path.resolve(root, "dist");

const distEntries = await readdir(distRoot, { recursive: true, withFileTypes: true });

const runtimeFiles = distEntries
  .filter((entry) => entry.isFile() && (entry.name.endsWith(".js") || entry.name.endsWith(".html")))
  .map((entry) => path.resolve(entry.parentPath, entry.name))
  .toSorted();

const artifactManifest = await Promise.all(
  runtimeFiles.map(async (file) => ({
    path: path.relative(distRoot, file).replaceAll("\\", "/"),
    sha256: createHash("sha256")
      .update(await readFile(file))
      .digest("hex"),
  })),
);

const serviceDigest = `sha256:${createHash("sha256")
  .update(JSON.stringify(artifactManifest))
  .digest("hex")}`;

const lockBytes = await readFile(path.resolve(root, "../../pnpm-lock.yaml"));

const provenance = {
  serviceVersion: packageJson.version,
  formatterVersion: formatterPackage.version,
  toolSchemaVersion: 1,
  sourceRevision: process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.SOURCE_REVISION ?? "uncommitted",
  deploymentId: process.env.VERCEL_DEPLOYMENT_ID ?? "local",
  lockDigest: `sha256:${createHash("sha256").update(lockBytes).digest("hex")}`,
  serviceDigest,
  artifactManifest,
  ui: {
    uri: "ui://stark-ai-focus/reader/1.0.0.html",
    sha256: createHash("sha256").update(bytes).digest("hex"),
  },
  sdk: {
    server: packageJson.dependencies["@modelcontextprotocol/server"],
    node: packageJson.dependencies["@modelcontextprotocol/node"],
    extApps: packageJson.dependencies["@modelcontextprotocol/ext-apps"],
  },
};

await writeFile(
  path.resolve(root, "dist/provenance.json"),
  `${JSON.stringify(provenance, null, 2)}\n`,
);
