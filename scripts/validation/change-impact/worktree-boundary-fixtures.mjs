import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { collect } from "../../../incubator/skills/engineering-workflows/change-impact/scripts/collect.mjs";
import { createFixture } from "./evaluate.mjs";

const checkFileBudget = (check, { packet, options }) =>
  check("excluded dependency/build/secret paths do not exhaust file budget", () => {
    for (const head of [packet.options.head, "WORKTREE"]) {
      const limited = collect({ ...options, head, limits: { maxFiles: 1 } });
      assert.deepEqual(
        limited.candidates.map((candidate) => candidate.path),
        ["src/flag.mjs"],
      );
      assert.ok(
        limited.coverage.omissions.some(
          (entry) => entry.path === "z-consumer.md" && entry.reason === "file-budget",
        ),
      );

      for (const file of [".env", "build/output.txt", "node_modules/example/index.js"]) {
        assert.notEqual(
          limited.coverage.omissions.find((entry) => entry.path === file)?.reason,
          "file-budget",
        );
      }
    }
  });

const checkGrowingFile = (check, { fixture, options }) =>
  check("a growing worktree file is read at most to the byte limit plus one", () => {
    const file = path.join(fixture.root, "z-growing.txt");
    fs.writeFileSync(file, "small\n");
    const inode = fs.statSync(file).ino;
    const fstat = fs.fstatSync;
    const read = fs.readSync;
    let targetFd;
    let consumed = 0;
    fs.fstatSync = (...args) => {
      const result = fstat(...args);

      if (result.ino === inode) {
        [targetFd] = args;
        fs.appendFileSync(file, Buffer.alloc(1024 * 1024, "x"));
      }

      return result;
    };

    fs.readSync = (...args) => {
      const length = read(...args);

      if (args[0] === targetFd) {
        consumed += length;
      }

      return length;
    };

    try {
      const limited = collect({ ...options, limits: { maxFileBytes: 128 } });
      assert.equal(consumed, 129);
      assert.ok(
        limited.coverage.omissions.some(
          (entry) => entry.path === "z-growing.txt" && entry.reason === "large-file",
        ),
      );
      assert.ok(!limited.candidates.some((candidate) => candidate.path === "z-growing.txt"));
    } finally {
      fs.fstatSync = fstat;
      fs.readSync = read;
      fs.unlinkSync(file);
    }
  });

const checkFifo = (check, { fixture, options, testCase, temporary }) =>
  check("a worktree file replaced by a FIFO is rejected without blocking", () => {
    const file = path.join(fixture.root, "z-consumer.md");
    const fifo = path.join(temporary, "source-fifo");
    execFileSync("mkfifo", [fifo]);

    const moduleUrl = new URL(
      "../../../incubator/skills/engineering-workflows/change-impact/scripts/collect.mjs",
      import.meta.url,
    ).href;

    const script = [
      'import fs from "node:fs"; import assert from "node:assert/strict";',
      `import { collect } from ${JSON.stringify(moduleUrl)};`,
      `const target = ${JSON.stringify(file)};`,
      "const open = fs.openSync; let swapped = false;",
      "fs.openSync = (name, ...args) => {",
      `  if (name === target && !swapped) { fs.renameSync(${JSON.stringify(fifo)}, target); swapped = true; }`,
      "  return open(name, ...args);",
      "};",
      `const packet = collect(${JSON.stringify(options)});`,
      "assert.equal(swapped, true);",
      'assert.ok(packet.coverage.omissions.some(entry => entry.path === "z-consumer.md" && entry.reason === "unreadable-or-changing"));',
      'assert.ok(!packet.candidates.some(entry => entry.path === "z-consumer.md"));',
    ].join("\n");

    try {
      execFileSync(process.execPath, ["--input-type=module", "-e", script], {
        encoding: "utf-8",
        stdio: "pipe",
        timeout: 10_000,
      });
    } finally {
      fs.unlinkSync(file);
      fs.writeFileSync(file, testCase.afterFiles["z-consumer.md"]);
    }
  });

const checkMissingBlob = (check, { temporary, testCase }) =>
  check("missing promisor blobs stay offline and do not create a Git index", () => {
    const missing = createFixture(testCase, path.join(temporary, "promisor"));

    const git = (args) =>
      execFileSync("git", ["-C", missing.root, ...args], {
        encoding: "utf-8",
        stdio: ["ignore", "pipe", "pipe"],
        timeout: 5000,
        env: { ...process.env, GIT_NO_LAZY_FETCH: "0" },
      }).trim();

    const blob = git(["rev-parse", `${missing.head}:z-consumer.md`]);
    const marker = path.join(temporary, "fetch-attempted");
    const trap = path.join(temporary, "fetch-trap.mjs");
    fs.writeFileSync(
      trap,
      `import fs from "node:fs"; fs.writeFileSync(${JSON.stringify(marker)}, "attempted"); process.exit(1);\n`,
    );
    git(["config", "core.repositoryformatversion", "1"]);
    git(["config", "extensions.partialclone", "origin"]);
    git(["config", "remote.origin.promisor", "true"]);
    git(["config", "remote.origin.url", `ext::${process.execPath} ${trap}`]);
    fs.unlinkSync(path.join(missing.root, ".git/objects", blob.slice(0, 2), blob.slice(2)));
    // Prove this fixture would invoke the transport when lazy fetch is allowed.
    assert.throws(() => git(["-c", "protocol.ext.allow=always", "cat-file", "-s", blob]));
    assert.equal(fs.existsSync(marker), true);
    fs.unlinkSync(marker);
    const result = collect(missing.packet.options);
    assert.equal(fs.existsSync(marker), false);
    assert.equal(fs.existsSync(path.join(missing.root, ".git/index")), false);
    assert.ok(
      result.coverage.omissions.some(
        (entry) => entry.path === "z-consumer.md" && entry.reason === "unreadable-or-changing",
      ),
    );
  });

export const checkWorktreeBoundaries = async (check, context) => {
  await checkFileBudget(check, context);
  await checkGrowingFile(check, context);
  await checkFifo(check, context);
  await checkMissingBlob(check, context);
};
