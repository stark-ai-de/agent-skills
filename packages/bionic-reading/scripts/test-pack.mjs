import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const directory = mkdtempSync(path.join(tmpdir(), "bionic-reading-pack-"));

try {
  let archive = process.argv[2] && path.resolve(process.argv[2]);

  if (!archive) {
    execFileSync("npm", ["pack", "--pack-destination", directory], { stdio: "ignore" });

    const archiveName = readdirSync(directory).find((name) => name.endsWith(".tgz"));

    assert.ok(archiveName);

    archive = path.join(directory, archiveName);
  }

  execFileSync("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", archive], {
    cwd: directory,
    stdio: "ignore",
  });

  const output = execFileSync(
    process.execPath,
    [
      "--input-type=module",
      "--eval",
      `
    const api = await import("@stark-ai-de/bionic-reading");
    process.stdout.write(api.transformMarkdown("Reading helps", api.DEFAULT_BIONIC_OPTIONS, {isStreaming:false}).markdown);
  `,
    ],
    { cwd: directory, encoding: "utf-8" },
  );

  assert.equal(output, "**Read**ing **hel**ps");

  const prompt = execFileSync(
    "npm",
    ["exec", "--offline", "--", "bionic-reading", "prompt", "--json"],
    { cwd: directory, encoding: "utf-8" },
  );

  assert.equal(JSON.parse(prompt).operation, "prompt");

  const formatted = execFileSync("npm", ["exec", "--offline", "--", "bionic-reading", "format"], {
    cwd: directory,
    encoding: "utf-8",
    input: "Reading helps",
  });

  assert.equal(formatted, "**Read**ing **hel**ps");
  console.log("packed core import smoke test passed");
} finally {
  rmSync(directory, { recursive: true, force: true });
}
