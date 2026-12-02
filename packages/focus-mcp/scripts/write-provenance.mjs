import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { READER_RESOURCE_URI, TOOL_SCHEMA_VERSION } from "../dist/limits.js";

const root = path.resolve(import.meta.dirname, "..");
const reader = `reader-${path.basename(new URL(READER_RESOURCE_URI).pathname)}`;

const [service, formatter, lock, html] = await Promise.all([
  readFile(path.join(root, "package.json"), "utf-8").then(JSON.parse),
  readFile(path.join(root, "../bionic-reading/package.json"), "utf-8").then(JSON.parse),
  readFile(path.join(root, "../../pnpm-lock.yaml")),
  readFile(path.join(root, "dist", reader)),
]);

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

const provenance = {
  serviceVersion: service.version,
  formatterVersion: formatter.version,
  toolSchemaVersion: TOOL_SCHEMA_VERSION,
  sourceRevision: process.env.SOURCE_REVISION ?? process.env.VERCEL_GIT_COMMIT_SHA ?? "uncommitted",
  lockDigest: `sha256:${sha256(lock)}`,
  ui: { uri: READER_RESOURCE_URI, sha256: sha256(html) },
  sdk: {
    server: service.dependencies["@modelcontextprotocol/server"],
    node: service.dependencies["@modelcontextprotocol/node"],
    extApps: service.dependencies["@modelcontextprotocol/ext-apps"],
  },
};

await writeFile(
  path.join(root, "dist/provenance.json"),
  `${JSON.stringify(provenance, null, 2)}\n`,
);
