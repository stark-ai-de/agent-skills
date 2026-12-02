import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const bytes = await readFile(resolve(root, "dist/reader-1.0.0.html"));
const packageJson = JSON.parse(await readFile(resolve(root, "package.json"), "utf8"));
const formatterPackage = JSON.parse(
  await readFile(resolve(root, "../bionic-reading/package.json"), "utf8"),
);
const distRoot = resolve(root, "dist");
const runtimeFiles = (await readdir(distRoot, { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile() && (entry.name.endsWith(".js") || entry.name.endsWith(".html")))
  .map((entry) => resolve(entry.parentPath, entry.name))
  .sort((left, right) => left.localeCompare(right));
const artifactManifest = [];
for (const path of runtimeFiles) {
  artifactManifest.push({
    path: relative(distRoot, path).replaceAll("\\", "/"),
    sha256: createHash("sha256")
      .update(await readFile(path))
      .digest("hex"),
  });
}
const serviceDigest = `sha256:${createHash("sha256")
  .update(JSON.stringify(artifactManifest))
  .digest("hex")}`;
const lockBytes = await readFile(resolve(root, "../../pnpm-lock.yaml"));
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
await writeFile(resolve(root, "dist/provenance.json"), `${JSON.stringify(provenance, null, 2)}\n`);
