import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  copyGitCandidateRepository,
  fingerprintGitCandidateRepository,
  listGitCandidatePaths,
} from "./smoke-install-contract.mjs";

export const checkParentSymlink = ({ tmpRoot, runGit, writeFixtureFile }) => {
  const parentSymlinkRepositoryRoot = path.join(tmpRoot, "parent-symlink-source");
  const parentSymlinkDestinationRoot = path.join(tmpRoot, "parent-symlink-copy");
  const parentSymlinkOutsideRoot = path.join(tmpRoot, "parent-symlink-outside");
  fs.mkdirSync(parentSymlinkRepositoryRoot, { recursive: true });
  runGit(["init", "--quiet"], parentSymlinkRepositoryRoot);
  writeFixtureFile(parentSymlinkRepositoryRoot, "a-safe.txt", "safe candidate\n");
  writeFixtureFile(
    parentSymlinkRepositoryRoot,
    "tracked-parent/tracked.txt",
    "original tracked bytes\n",
  );
  runGit(["add", "a-safe.txt", "tracked-parent/tracked.txt"], parentSymlinkRepositoryRoot);
  writeFixtureFile(parentSymlinkRepositoryRoot, ".git/info/exclude", "tracked-parent\n");
  fs.mkdirSync(parentSymlinkOutsideRoot, { recursive: true });
  fs.writeFileSync(
    path.join(parentSymlinkOutsideRoot, "tracked.txt"),
    "external bytes must not be copied\n",
  );
  fs.rmSync(path.join(parentSymlinkRepositoryRoot, "tracked-parent"), {
    force: true,
    recursive: true,
  });
  fs.symlinkSync(
    parentSymlinkOutsideRoot,
    path.join(parentSymlinkRepositoryRoot, "tracked-parent"),
    process.platform === "win32" ? "junction" : "dir",
  );

  assert.deepEqual(listGitCandidatePaths(parentSymlinkRepositoryRoot), [
    "a-safe.txt",
    "tracked-parent/tracked.txt",
  ]);
  assert.throws(
    () => fingerprintGitCandidateRepository(parentSymlinkRepositoryRoot),
    /symbolic link.*tracked-parent/iu,
  );
  assert.throws(
    () => copyGitCandidateRepository(parentSymlinkRepositoryRoot, parentSymlinkDestinationRoot),
    /symbolic link.*tracked-parent/iu,
  );
  assert.equal(fs.existsSync(parentSymlinkDestinationRoot), false);
  assert.equal(
    fs.readFileSync(path.join(parentSymlinkOutsideRoot, "tracked.txt"), "utf-8"),
    "external bytes must not be copied\n",
  );
};

export const checkLeafSymlink = ({ tmpRoot, runGit, writeFixtureFile }) => {
  const leafSymlinkRepositoryRoot = path.join(tmpRoot, "leaf-symlink-source");
  const leafSymlinkDestinationRoot = path.join(tmpRoot, "leaf-symlink-copy");
  const leafSymlinkOutsideFile = path.join(tmpRoot, "leaf-symlink-outside.txt");
  fs.mkdirSync(leafSymlinkRepositoryRoot, { recursive: true });
  runGit(["init", "--quiet"], leafSymlinkRepositoryRoot);
  writeFixtureFile(leafSymlinkRepositoryRoot, "a-safe.txt", "safe candidate\n");
  writeFixtureFile(leafSymlinkRepositoryRoot, "tracked-link.txt", "original tracked bytes\n");
  runGit(["add", "a-safe.txt", "tracked-link.txt"], leafSymlinkRepositoryRoot);
  fs.writeFileSync(leafSymlinkOutsideFile, "external leaf bytes must not be copied\n");
  fs.rmSync(path.join(leafSymlinkRepositoryRoot, "tracked-link.txt"));
  fs.symlinkSync(leafSymlinkOutsideFile, path.join(leafSymlinkRepositoryRoot, "tracked-link.txt"));

  assert.deepEqual(listGitCandidatePaths(leafSymlinkRepositoryRoot), [
    "a-safe.txt",
    "tracked-link.txt",
  ]);
  assert.throws(
    () => fingerprintGitCandidateRepository(leafSymlinkRepositoryRoot),
    /symbolic link.*tracked-link\.txt/iu,
  );
  assert.throws(
    () => copyGitCandidateRepository(leafSymlinkRepositoryRoot, leafSymlinkDestinationRoot),
    /symbolic link.*tracked-link\.txt/iu,
  );
  assert.equal(fs.existsSync(leafSymlinkDestinationRoot), false);
  assert.equal(
    fs.readFileSync(leafSymlinkOutsideFile, "utf-8"),
    "external leaf bytes must not be copied\n",
  );
  assert.equal(
    fs.lstatSync(path.join(leafSymlinkRepositoryRoot, "tracked-link.txt")).isSymbolicLink(),
    true,
  );
};

export const checkDanglingSymlink = ({
  tmpRoot,
  runGit,
  writeFixtureFile,
  assertNoCleanCopyArtifacts,
}) => {
  const danglingSymlinkRepositoryRoot = path.join(tmpRoot, "dangling-symlink-source");
  const danglingSymlinkDestinationRoot = path.join(tmpRoot, "dangling-symlink-copy");
  fs.mkdirSync(danglingSymlinkRepositoryRoot, { recursive: true });
  runGit(["init", "--quiet"], danglingSymlinkRepositoryRoot);
  writeFixtureFile(danglingSymlinkRepositoryRoot, "tracked-dangling.txt", "original bytes\n");
  runGit(["add", "tracked-dangling.txt"], danglingSymlinkRepositoryRoot);
  fs.rmSync(path.join(danglingSymlinkRepositoryRoot, "tracked-dangling.txt"));
  fs.symlinkSync(
    path.join(tmpRoot, "missing-dangling-target.txt"),
    path.join(danglingSymlinkRepositoryRoot, "tracked-dangling.txt"),
  );
  assert.throws(
    () => fingerprintGitCandidateRepository(danglingSymlinkRepositoryRoot),
    /symbolic link.*tracked-dangling\.txt/iu,
  );
  assert.throws(
    () => copyGitCandidateRepository(danglingSymlinkRepositoryRoot, danglingSymlinkDestinationRoot),
    /symbolic link.*tracked-dangling\.txt/iu,
  );
  assertNoCleanCopyArtifacts(tmpRoot, danglingSymlinkDestinationRoot);
};

const supportsInvalidUtf8Path = (invalidUtf8Path) => {
  try {
    fs.writeFileSync(invalidUtf8Path, "invalid path bytes\n");

    return fs.existsSync(invalidUtf8Path);
  } catch (error) {
    if (!["EINVAL", "ENOTSUP"].includes(error?.code)) {
      throw error;
    }
  }

  return false;
};

export const checkInvalidUtf8 = ({ tmpRoot, runGit, assertNoCleanCopyArtifacts }) => {
  let invalidUtf8FixtureStatus =
    " Invalid UTF-8 Git-path fixture skipped: required capability unavailable.";

  if (process.platform !== "win32") {
    const invalidUtf8RepositoryRoot = path.join(tmpRoot, "invalid-utf8-source");
    const invalidUtf8DestinationRoot = path.join(tmpRoot, "invalid-utf8-copy");
    fs.mkdirSync(invalidUtf8RepositoryRoot, { recursive: true });
    runGit(["init", "--quiet"], invalidUtf8RepositoryRoot);

    const invalidUtf8Name = Buffer.concat([
      Buffer.from("invalid-"),
      Buffer.from([0xff]),
      Buffer.from(".txt"),
    ]);

    const invalidUtf8Path = Buffer.concat([
      Buffer.from(invalidUtf8RepositoryRoot),
      Buffer.from(path.sep),
      invalidUtf8Name,
    ]);

    if (supportsInvalidUtf8Path(invalidUtf8Path)) {
      runGit(["add", "-A"], invalidUtf8RepositoryRoot);
      assert.throws(
        () => fingerprintGitCandidateRepository(invalidUtf8RepositoryRoot),
        /Git returned a candidate path that is not valid UTF-8/u,
      );
      assert.throws(
        () => copyGitCandidateRepository(invalidUtf8RepositoryRoot, invalidUtf8DestinationRoot),
        /Git returned a candidate path that is not valid UTF-8/u,
      );
      assertNoCleanCopyArtifacts(tmpRoot, invalidUtf8DestinationRoot);
      invalidUtf8FixtureStatus = " Invalid UTF-8 Git-path fixture executed.";
    }
  }

  return invalidUtf8FixtureStatus;
};
