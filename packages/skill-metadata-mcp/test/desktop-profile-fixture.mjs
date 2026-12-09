import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { unzipSync } from "fflate";
import { withOpenAiStage } from "../../../scripts/lib/openai-projection.mjs";
import { createDirectoryArchive } from "../../../scripts/lib/projection-archives.mjs";

const copyTrackedFiles = (root, checkout) => {
  const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf-8" })
    .split("\0")
    .filter(Boolean);

  for (const relative of tracked) {
    const from = path.join(root, relative);
    const to = path.join(checkout, relative);

    fs.mkdirSync(path.dirname(to), { recursive: true });

    if (fs.lstatSync(from).isSymbolicLink()) {
      fs.symlinkSync(fs.readlinkSync(from), to);
    } else {
      fs.copyFileSync(from, to);
    }
  }
};

export const prepareDesktopCheckout = (root, checkout) => {
  copyTrackedFiles(root, checkout);

  const sourcePath = path.join(checkout, "plugins/stark-ai-developer.source.json");
  const fixtureSource = JSON.parse(fs.readFileSync(sourcePath));
  fixtureSource.openai.activeProfile = "desktop-local";
  fixtureSource.distributions.openaiPlugin = "stark-ai-developer-desktop";
  fixtureSource.outputs.openaiArchive = "dist/openai/stark-ai-developer-desktop-1.0.1.zip";
  fs.writeFileSync(sourcePath, `${JSON.stringify(fixtureSource, null, 2)}\n`);
  const git = (args) => execFileSync("git", args, { cwd: checkout, stdio: "pipe" });
  git(["init", "--quiet"]);
  git(["add", "."]);
  git([
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=fixture@example.test",
    "commit",
    "--quiet",
    "-m",
    "isolated fixture",
  ]);

  for (const relative of ["node_modules", "packages/skill-metadata-mcp/node_modules"]) {
    fs.symlinkSync(
      path.join(root, relative),
      path.join(checkout, relative),
      process.platform === "win32" ? "junction" : "dir",
    );
  }

  return fixtureSource;
};

export const assertReproducibleDesktop = (checkout, temp) => {
  const desktopArchives = [];

  for (let index = 0; index < 2; index += 1) {
    const packageRoot = path.join(checkout, "packages/skill-metadata-mcp");
    fs.rmSync(path.join(packageRoot, "dist"), { recursive: true, force: true });

    const built = spawnSync(process.execPath, ["build.mjs", "stdio"], {
      cwd: packageRoot,
      encoding: "utf-8",
    });

    assert.equal(built.status, 0, built.stderr || built.stdout);
    desktopArchives.push(
      withOpenAiStage(
        checkout,
        ({ stage }) =>
          createDirectoryArchive({
            sourceRoot: stage,
            output: path.join(temp, `desktop-${index}.zip`),
            archiveRoot: "",
          }),
        { profile: "desktop-local" },
      ),
    );
  }

  assert.equal(desktopArchives[0].sha256, desktopArchives[1].sha256);
  assertDesktopArchive(desktopArchives[0].output, temp);
};

const assertDesktopArchive = (archivePath, temp) => {
  const files = unzipSync(fs.readFileSync(archivePath));
  const manifest = JSON.parse(Buffer.from(files[".codex-plugin/plugin.json"]));
  assert.equal(manifest.name, "stark-ai-developer-desktop");
  assert.equal(manifest.version, "1.0.1");
  const install = path.join(temp, "install");
  fs.mkdirSync(install);
  const bundle = path.join(install, "index.mjs");
  fs.writeFileSync(bundle, files["server/dist/index.mjs"]);

  const input = `${JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "isolated-release", version: "1.0.0" },
    },
  })}\n`;

  const offline = spawnSync(process.execPath, [bundle], {
    cwd: install,
    input,
    encoding: "utf-8",
    timeout: 5000,
  });

  assert.equal(offline.status, 0, offline.stderr);
  assert.match(offline.stdout, /stark-ai-metadata-validator/u);
};
