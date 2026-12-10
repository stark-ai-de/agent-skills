// Hermetic Git fixtures only; no staging or user-repository mutation.
// SPDX-License-Identifier: Apache-2.0
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  cp,
  mkdtemp,
  mkdir,
  readFile,
  writeFile,
  readdir,
  rm,
  symlink,
  rename,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const source = path.resolve(import.meta.dirname, "..");

const buildTree = async (directory, git) => {
  const entries = await readdir(directory, { withFileTypes: true });
  const children = entries.filter((entry) => entry.name !== ".git");

  const objects = await Promise.all(
    children.map(async (entry) => {
      const absolute = path.join(directory, entry.name);

      if (entry.isDirectory()) {
        return `040000 tree ${await buildTree(absolute, git)}\t${entry.name}`;
      }

      const bytes = await readFile(absolute);

      return `100644 blob ${git(["hash-object", "-w", "--stdin"], bytes)}\t${entry.name}`;
    }),
  );

  return git(["mktree"], `${objects.toSorted().join("\n")}\n`);
};

const fillLegacyAliases = async (skill) => {
  // Synthetic fixtures may omit legacy compatibility files.
  const aliases = [
    "assets/graphite-grain/configurator.mjs",
    "assets/graphite-grain/configurator.html",
    "assets/graphite-grain/relaxed.css",
    "scripts/cache_icon.py",
  ];

  await Promise.all(
    aliases.map(async (relative) => {
      const target = path.join(skill, relative);

      await mkdir(path.dirname(target), { recursive: true });

      try {
        await readFile(target);
      } catch (error) {
        if (error.code !== "ENOENT") {
          throw error;
        }

        await writeFile(target, "Synthetic fixture only\n");
      }
    }),
  );
};

const fixture = async function fixture() {
  const temp = await mkdtemp(path.join(tmpdir(), "visual-report-export-"));

  const repo = path.join(temp, "repo");
  const skill = path.join(repo, "incubator/skills/engineering-workflows/visual-reports");

  await mkdir(skill, { recursive: true });
  await cp(source, skill, { recursive: true });

  await fillLegacyAliases(skill);

  await writeFile(
    path.join(repo, "LICENSE"),
    "Synthetic test license, not a distributable bundle\n",
  );

  const git = (args, input) =>
    execFileSync("git", ["-C", repo, ...args], { input, encoding: "utf-8" }).trim();

  git(["init", "-q"]);

  const revision = git([
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=fixture@example.invalid",
    "commit-tree",
    await buildTree(repo, git),
    "-m",
    "Synthetic export fixture",
  ]);

  git(["update-ref", "HEAD", revision]);
  // Populate the fixture working tree/index by clone, never stage a user's files.
  // A clone has a normal index; no index is touched in the original source workspace.
  const clean = path.join(temp, "clean");
  execFileSync("git", ["clone", "--quiet", "--no-local", repo, clean]);

  const run = (destination, check = false) =>
    execFileSync(
      process.execPath,
      [
        path.join(
          clean,
          "incubator/skills/engineering-workflows/visual-reports/scripts/export-assets.mjs",
        ),
        "--destination",
        destination,
        ...(check ? ["--check"] : []),
      ],
      { encoding: "utf-8", stdio: ["ignore", "pipe", "pipe"] },
    );

  return { temp, repo: clean, run, revision };
};

const checkBundleContents = async (bundle, manifest, temp) => {
  await Promise.all(
    manifest.files.map(async ({ file, sha256 }) => {
      const bytes = await readFile(path.join(bundle, file));

      assert.equal(createHash("sha256").update(bytes).digest("hex"), sha256);
    }),
  );
  assert.ok(manifest.files.some((entry) => entry.file === "configurator.mjs"));
  execFileSync(process.execPath, [
    path.join(bundle, "scripts/render-report.mjs"),
    "--gallery",
    path.join(temp, "gallery"),
  ]);

  const gallery = await readFile(path.join(temp, "gallery/r24/r24.html"), "utf-8");

  assert.ok(gallery.includes("Zeitplan"));
};

const checkBundleTampering = async (bundle, exportFixture) => {
  const assets = path.join(bundle, "assets");
  const outside = path.join(exportFixture.temp, "outside-assets");

  await rename(assets, outside);
  await symlink(outside, assets, "dir");
  assert.throws(() => exportFixture.run(bundle, true), /Unsafe bundle directory/u);
  assert.throws(() => exportFixture.run(bundle), /Unsafe bundle directory/u);
  await rm(assets, { force: true });
  await rename(outside, assets);
  await writeFile(path.join(assets, "report-runtime.css"), "tampered");
  assert.throws(() => exportFixture.run(bundle, true));
};

test("committed portable bundle verifies digests and runs the renderer offline", async () => {
  const f = await fixture();

  try {
    const bundle = path.join(f.temp, "bundle");
    f.run(bundle);
    f.run(bundle, true);
    const manifest = JSON.parse(await readFile(path.join(bundle, "manifest.json"), "utf-8"));
    assert.equal(manifest.source.revision, f.revision);

    await checkBundleContents(bundle, manifest, f.temp);
    await checkBundleTampering(bundle, f);
  } finally {
    await rm(f.temp, { recursive: true, force: true });
  }
});

test("export refuses source destinations, symlink redirects and dirty source", async () => {
  const f = await fixture();

  try {
    assert.throws(() => f.run(path.join(f.repo, "not-allowed")));
    const redirect = path.join(f.temp, "redirect");
    await symlink(f.repo, redirect, "dir");
    assert.throws(() => f.run(path.join(redirect, "not-allowed")));
    const skill = path.join(f.repo, "incubator/skills/engineering-workflows/visual-reports");
    await writeFile(path.join(skill, "uncommitted.txt"), "not reviewed");
    assert.throws(() => f.run(path.join(f.temp, "bundle")));
  } finally {
    await rm(f.temp, { recursive: true, force: true });
  }
});
