import fs from "node:fs";
import { buildInputDigest, digest } from "../../scripts/lib/metadata-mcp-build.mjs";
import path from "node:path";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";

const collectNotices = (directory) => {
  for (const file of fs.readdirSync(directory).toSorted()) {
    if (
      /^(?:licen[cs]e|notice)(?:\..*)?$/iu.test(file) &&
      fs.statSync(path.join(directory, file)).isFile()
    ) {
      notices.push(fs.readFileSync(path.join(directory, file), "utf-8"));
    }
  }
};

const dependencyDirectory = (entry, name) => {
  let dependency = path.dirname(entry);

  while (
    !fs.existsSync(path.join(dependency, "package.json")) ||
    JSON.parse(fs.readFileSync(path.join(dependency, "package.json"), "utf-8")).name !== name
  ) {
    const parent = path.dirname(dependency);

    if (parent === dependency) {
      throw new Error(`Cannot locate dependency notice: ${name}`);
    }

    dependency = parent;
  }

  return dependency;
};

const visit = function visit(directory) {
  const pkg = JSON.parse(fs.readFileSync(path.join(directory, "package.json"), "utf-8"));
  const key = `${pkg.name}@${pkg.version}`;

  if (seen.has(key)) {
    return;
  }

  seen.add(key);
  notices.push(`\n===== ${key} (${pkg.license ?? "SEE LICENSE"}) =====\n`);

  collectNotices(directory);

  const require = createRequire(path.join(directory, "package.json"));

  for (const name of Object.keys(pkg.dependencies ?? {}).toSorted()) {
    visit(dependencyDirectory(require.resolve(name), name));
  }
};

const root = import.meta.dirname;
const [mode] = process.argv.slice(2);

if (!["http", "stdio"].includes(mode)) {
  throw new Error("Expected build mode http or stdio");
}

const child = spawnSync(
  "bun",
  [
    "build",
    `src/${mode}.mjs`,
    "--target=node",
    `--outfile=dist/${mode === "stdio" ? "index" : "http"}.mjs`,
  ],
  { cwd: root, stdio: "inherit" },
);

if (child.error || child.status !== 0) {
  throw new Error("MCP bundle build failed");
}

// Retain notices for the pinned dependency closure; no startup installation.
const seen = new Set();
const notices = [];

visit(root);

fs.writeFileSync(path.join(root, "dist/THIRD-PARTY-NOTICES.txt"), notices.join("\n"));

const output = mode === "stdio" ? "index.mjs" : "http.mjs";

fs.writeFileSync(
  path.join(root, `dist/BUILD-MANIFEST-${mode}.json`),
  `${JSON.stringify(
    {
      schemaVersion: 1,
      inputDigest: buildInputDigest(root),
      output,
      sha256: digest(fs.readFileSync(path.join(root, "dist", output))),
      noticesSha256: digest(fs.readFileSync(path.join(root, "dist/THIRD-PARTY-NOTICES.txt"))),
    },
    null,
    2,
  )}\n`,
);

// Vercel Other builds require a non-empty, deliberately public static directory.
if (mode === "http") {
  fs.mkdirSync(path.join(root, "public"), { recursive: true });
  const challengePath = path.join(root, "public/.well-known/openai-apps-challenge");
  fs.rmSync(challengePath, { force: true });

  if (process.env.OPENAI_APPS_CHALLENGE) {
    fs.mkdirSync(path.dirname(challengePath), { recursive: true });
    fs.writeFileSync(challengePath, process.env.OPENAI_APPS_CHALLENGE);
  }

  fs.writeFileSync(
    path.join(root, "public/index.html"),
    '<!doctype html><html lang="en"><meta charset="utf-8"><title>Skill metadata MCP</title><h1>Skill metadata MCP</h1><p>Send MCP requests to /mcp. Service status: <a href="/health">/health</a>.</p><p><a href="https://stark-ai-de.github.io/agent-skills/privacy/">Privacy</a></p></html>\n',
  );
}
