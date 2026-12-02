import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const bytes = await readFile(resolve(root, "dist/reader-1.0.0.html"));
const packageJson = JSON.parse(await readFile(resolve(root, "package.json"), "utf8"));
const formatterPackage = JSON.parse(
  await readFile(resolve(root, "../bionic-reading/package.json"), "utf8"),
);
const provenance = {
  serviceVersion: packageJson.version,
  formatterVersion: formatterPackage.version,
  toolSchemaVersion: 1,
  sourceRevision: process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.SOURCE_REVISION ?? "uncommitted",
  deploymentId: process.env.VERCEL_DEPLOYMENT_ID ?? "local",
  lockDigest: process.env.LOCK_DIGEST ?? "unavailable",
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
