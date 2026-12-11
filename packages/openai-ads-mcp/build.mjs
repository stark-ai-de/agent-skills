import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import nodePath from "node:path";

const packageRoot = import.meta.dirname;

/** Deterministic native ESM staging, without environment secrets, database access or DDL. */
export const buildRuntime = function buildRuntime(root = packageRoot) {
  const record = function record(directory) {
    for (const entry of readdirSync(directory, { withFileTypes: true }).toSorted((a, b) =>
      a.name.localeCompare(b.name),
    )) {
      const file = nodePath.join(directory, entry.name);

      if (entry.isDirectory()) {
        record(file);
      } else if (entry.isFile()) {
        files[nodePath.relative(output, file)] = createHash("sha256")
          .update(readFileSync(file))
          .digest("hex");
      } else {
        throw new Error("Runtime staging contains an unsupported file type.");
      }
    }
  };

  const output = nodePath.join(root, "dist");
  rmSync(output, { recursive: true, force: true });
  mkdirSync(output, { recursive: true });
  cpSync(nodePath.join(root, "src"), nodePath.join(output, "src"), { recursive: true });
  cpSync(nodePath.join(root, "package.json"), nodePath.join(output, "package.json"));
  mkdirSync(nodePath.join(output, "references"), { recursive: true });
  cpSync(
    nodePath.join(root, "references/advertiser-contract.json"),
    nodePath.join(output, "references/advertiser-contract.json"),
  );
  mkdirSync(nodePath.join(output, "migrations"), { recursive: true });

  for (const name of readdirSync(nodePath.join(root, "migrations")).toSorted()) {
    if (!/^\d+_[a-z0-9_]+\.sql$/u.test(name)) {
      continue;
    }

    cpSync(nodePath.join(root, "migrations", name), nodePath.join(output, "migrations", name));
  }

  const files = {};

  record(output);
  writeFileSync(
    nodePath.join(output, "BUILD-MANIFEST.json"),
    `${JSON.stringify({ schemaVersion: 1, files }, null, 2)}\n`,
  );
  // Vercel's Other preset requires a nonempty public directory. Live routes are
  // explicitly rewritten to the function; no configuration or secrets are static.
  mkdirSync(nodePath.join(root, "public"), { recursive: true });
  writeFileSync(
    nodePath.join(root, "public/service.txt"),
    "stark AI Ads MCP. Service status: /health\n",
  );

  return { output, files };
};

if (process.argv[1] && import.meta.filename === process.argv[1]) {
  buildRuntime();
  console.log("stark AI Ads native runtime staged with its pinned contract and migration ledger.");
}
