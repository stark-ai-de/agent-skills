import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile, realpath, lstat } from "node:fs/promises";
import path from "node:path";
import { resolveExportTarget } from "./lib/export-path.mjs";

const skill = path.resolve(import.meta.dirname, "..");
const git = (...args) => execFileSync("git", ["-C", skill, ...args], { encoding: "utf-8" }).trim();
const args = process.argv.slice(2);
const destinationIndex = args.indexOf("--destination");

if (
  destinationIndex === -1 ||
  !args[destinationIndex + 1] ||
  args.some((arg, i) => i !== destinationIndex + 1 && !["--destination", "--check"].includes(arg))
) {
  throw new Error("Usage: node scripts/export-assets.mjs --destination <directory> [--check]");
}

const destination = path.resolve(args[destinationIndex + 1]);
const repo = await realpath(git("rev-parse", "--show-toplevel"));
const skillPath = path.relative(repo, skill).split(path.sep).join("/");

const existingAncestor = async function existingAncestor(directory) {
  try {
    return await realpath(directory);
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }

    return existingAncestor(path.dirname(directory));
  }
};

const ancestor = await existingAncestor(destination);

if (ancestor === repo || ancestor.startsWith(repo + path.sep)) {
  throw new Error("Export into a consumer directory outside the skill source repository.");
}

const inputs = {
  // Keep the original flat entry points for existing consumers.
  "configurator.mjs": "assets/graphite-grain/configurator.mjs",
  "configurator.html": "assets/graphite-grain/configurator.html",
  "relaxed.css": "assets/graphite-grain/relaxed.css",
  "cache_icon.py": "scripts/cache_icon.py",
  "LICENSE.txt": path.relative(skill, path.join(repo, "LICENSE")),
};

// Preserve canonical relative imports so the complete renderer runs offline from the bundle.
for (const input of git(
  "ls-files",
  "--",
  "SKILL.md",
  "agents",
  "assets",
  "references",
  "scripts",
  "tests",
)
  .split("\n")
  .filter(Boolean)) {
  inputs[input] = input;
}

for (const required of [
  "scripts/render-report.mjs",
  "assets/report-runtime.js",
  "assets/report-runtime.css",
  "assets/report-recipes.mjs",
  "scripts/lib/report-state.mjs",
  "scripts/lib/report-markdown.mjs",
  "references/renderer.md",
]) {
  if (!inputs[required]) {
    throw new Error(`Missing committed renderer input: ${required}`);
  }
}

if (git("status", "--porcelain", "--untracked-files=all", "--", ".")) {
  throw new Error("Uncommitted skill source; commit the complete snapshot before export.");
}

const verifyInput = async (input) => {
  git("ls-files", "--error-unmatch", "--", input);

  if (git("status", "--porcelain", "--", input)) {
    throw new Error(`Uncommitted source: ${input}`);
  }

  const info = await lstat(path.join(skill, input));

  if (!info.isFile()) {
    throw new Error(`Not a regular file: ${input}`);
  }
};

let inputsVerified = Promise.resolve();

for (const input of Object.values(inputs)) {
  inputsVerified = inputsVerified.then(() => verifyInput(input));
}

await inputsVerified;

const payloads = await Promise.all(
  Object.entries(inputs)
    .toSorted(([a], [b]) => a.localeCompare(b))
    .map(async ([file, input]) => {
      const bytes = await readFile(path.join(skill, input));

      return { file, input, bytes, sha256: createHash("sha256").update(bytes).digest("hex") };
    }),
);

const manifest = {
  version: 1,
  generated: true,
  source: {
    repository: "https://github.com/stark-ai-de/agent-skills",
    revision: git("rev-parse", "HEAD"),
    skillPath,
  },
  files: payloads.map(({ file, input, sha256 }) => ({
    file,
    source: path.posix.normalize(`${skillPath}/${input}`),
    sha256,
  })),
};

const outputs = [
  ...payloads,
  { file: "manifest.json", bytes: Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`) },
];

const checkOnly = args.includes("--check");

if (!checkOnly) {
  await mkdir(destination, { recursive: true });
}

const processOutput = async ({ file, bytes }) => {
  const target = await resolveExportTarget(destination, file, { create: !checkOnly });

  if (checkOnly) {
    const current = await readFile(target);

    if (!current.equals(bytes)) {
      throw new Error(`Bundle differs: ${file}`);
    }
  } else {
    await writeFile(target, bytes);
  }
};

let outputsProcessed = Promise.resolve();

for (const output of outputs) {
  outputsProcessed = outputsProcessed.then(() => processOutput(output));
}

await outputsProcessed;

console.log(
  `${outputs.length} files ${checkOnly ? "verified" : "exported"}; ${manifest.source.revision}`,
);
