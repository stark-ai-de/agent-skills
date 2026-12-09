import { usage, fail, output, testCheckpoint } from "./backup-cli-support.mjs";
import {
  readStableDescriptor,
  sameIdentity,
  statIdentity,
  writeAndVerifyBackup,
} from "./backup-write-verification.mjs";
import fs from "node:fs";
import path from "node:path";

import { parseArgs } from "./backup-arguments.mjs";
import {
  buildPlan,
  revalidateSource,
  sanitizeSegment,
  sha256,
  toManifestPath,
} from "./backup-plan.mjs";
import {
  assertPathSnapshot,
  capturePathSnapshot,
  openStableRegularFile,
  readStablePath,
  secureOpenFlags,
} from "./backup-path-security.mjs";
import {
  defaultBackupRoot,
  identityHash,
  isWithin,
  resolvePhysicalPathWithMissingTail,
  timestamp,
} from "./backup-location.mjs";

const manifestName = "backup-manifest.json";

const inspectPath = function inspectPath(value, label, { allowMissing = false } = {}) {
  const resolved = path.resolve(value);
  const filesystemRoot = path.parse(resolved).root;
  const components = path.relative(filesystemRoot, resolved).split(path.sep).filter(Boolean);
  let current = filesystemRoot;
  let stat = fs.lstatSync(filesystemRoot);

  for (const component of components) {
    current = path.join(current, component);

    try {
      stat = fs.lstatSync(current);
    } catch (error) {
      if (allowMissing && error.code === "ENOENT") {
        return null;
      }

      throw new Error(`${label} is not accessible: ${current}: ${error.message}`, { cause: error });
    }

    if (stat.isSymbolicLink()) {
      throw new Error(`${label} contains symlink component: ${current}`);
    }
  }

  return stat;
};

const requireReadableDirectory = function requireReadableDirectory(value, label) {
  try {
    const stat = inspectPath(value, label);

    if (!stat.isDirectory()) {
      throw new Error(`${label} must be an existing directory: ${value}`);
    }

    fs.accessSync(value, fs.constants.R_OK | fs.constants.X_OK);

    return stat;
  } catch (error) {
    fail(error.message, 1);
  }
};

const requireReadableRegularFile = function requireReadableRegularFile(value, label) {
  try {
    const opened = openStableRegularFile(value, label);
    fs.closeSync(opened.descriptor);

    return opened.descriptorStat;
  } catch (error) {
    if (error.message.includes("regular")) {
      fail(error.message, 1);
    }

    try {
      const stat = inspectPath(value, label);

      if (!stat.isFile()) {
        throw new Error(`${label} must name an existing regular, non-symlink file: ${value}`, {
          cause: error,
        });
      }
    } catch (typeError) {
      fail(typeError.message, 1);
    }

    fail(error.message, 1);
  }
};

const walkRegularFiles = function walkRegularFiles(directory) {
  const files = [];

  const visit = function visit(current) {
    requireReadableDirectory(current, "legacy discovery directory");
    let entries;

    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch (error) {
      fail(`legacy discovery could not read directory: ${current}: ${error.message}`, 1);
    }

    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);

      if (entry.isDirectory()) {
        visit(fullPath);
      }

      if (entry.isFile()) {
        files.push(path.resolve(fullPath));
      }

      if (entry.isSymbolicLink()) {
        fail(`legacy discovery found symlink: ${fullPath}`, 1);
      }
    }
  };

  visit(directory);

  return files.toSorted();
};

const rejectBackupRootWithinMemories = function rejectBackupRootWithinMemories(
  backupRoot,
  memoriesRoot,
) {
  try {
    const physicalBackupRoot = resolvePhysicalPathWithMissingTail(backupRoot, "backup root");

    const physicalMemoriesRoot = resolvePhysicalPathWithMissingTail(
      memoriesRoot,
      "Codex memories root",
    );

    if (isWithin(physicalMemoriesRoot, physicalBackupRoot)) {
      fail(
        `backup root must be outside the resolved Codex memories tree; rejected ${path.resolve(backupRoot)}`,
        1,
      );
    }
  } catch (error) {
    fail(error.message, 1);
  }
};

const findGitWorktreeRoot = function findGitWorktreeRoot(start) {
  let current = path.resolve(start);

  while (true) {
    try {
      const markerPath = path.join(current, ".git");
      const marker = fs.lstatSync(markerPath);
      const head = marker.isDirectory() ? fs.lstatSync(path.join(markerPath, "HEAD")) : null;

      if (
        marker.isSymbolicLink() ||
        (head && (head.isFile() || head.isSymbolicLink())) ||
        (marker.isFile() && /^gitdir:\s*\S+/mu.test(readStablePath(markerPath, "Git marker")))
      ) {
        return current;
      }
    } catch (error) {
      if (!["ENOENT", "ENOTDIR"].includes(error.code)) {
        fail(`could not inspect Git worktree boundary at ${current}: ${error.message}`, 1);
      }
    }

    const parent = path.dirname(current);

    if (parent === current) {
      return null;
    }

    current = parent;
  }
};

const enterDirectory = function enterDirectory(name, { checkpoint = null, create = false, label }) {
  if (!name || [".", ".."].includes(name) || name.includes(path.sep)) {
    throw new Error(`${label} has an unsafe directory segment: ${name}`);
  }

  const parentBefore = fs.statSync(".", { bigint: true });
  const childPath = path.resolve(name);

  if (create) {
    try {
      fs.mkdirSync(name, { mode: 0o700 });
    } catch (error) {
      if (error.code !== "EEXIST") {
        throw error;
      }
    }
  }

  const before = fs.lstatSync(name, { bigint: true });

  if (before.isSymbolicLink() || !before.isDirectory()) {
    throw new Error(`${label} must contain only real directories: ${name}`);
  }

  process.chdir(name);

  try {
    if (checkpoint) {
      testCheckpoint(checkpoint);
    }

    const current = fs.statSync(".", { bigint: true });
    const after = fs.lstatSync(childPath, { bigint: true });
    const parentAfter = fs.statSync("..", { bigint: true });

    if (
      !current.isDirectory() ||
      !sameIdentity(before, current) ||
      !sameIdentity(after, current) ||
      !sameIdentity(parentBefore, parentAfter)
    ) {
      throw new Error(`${label} directory identity changed while entering: ${name}`);
    }

    return { path: childPath, stat: current };
  } catch (error) {
    let unwindError;

    try {
      process.chdir("..");

      if (!sameIdentity(parentBefore, fs.statSync(".", { bigint: true }))) {
        unwindError = new Error(`${label} parent identity changed while unwinding: ${name}`);
      }
    } catch (error_) {
      unwindError = error_;
    }

    if (unwindError) {
      throw new Error(
        `${error.message}; could not return to the verified ${label} parent: ${unwindError.message}`,
        { cause: error },
      );
    }

    throw error;
  }
};

const assertStorageCustody = function assertStorageCustody(storage, targetRepo) {
  assertPathSnapshot(storage.path, storage.pathSnapshot, "backup root");
  const leafStat = fs.lstatSync(storage.path, { bigint: true });

  if (!sameIdentity(leafStat, storage.stat)) {
    throw new Error(`backup root path no longer names the anchored directory: ${storage.path}`);
  }

  const physicalPath = fs.realpathSync.native(storage.path);

  if (physicalPath !== storage.physicalPath) {
    throw new Error(`backup root physical custody changed: ${storage.path}`);
  }

  const targetBoundary = findGitWorktreeRoot(targetRepo) ?? path.resolve(targetRepo);

  if (isWithin(targetBoundary, physicalPath) || findGitWorktreeRoot(physicalPath)) {
    throw new Error(`backup root moved inside a Git worktree: ${physicalPath}`);
  }

  if (storage.forbiddenPhysicalRoot) {
    const forbidden = resolvePhysicalPathWithMissingTail(
      storage.forbiddenPhysicalRoot,
      "Codex memories root",
    );

    if (isWithin(forbidden, physicalPath)) {
      throw new Error(`backup root moved inside the resolved Codex memories tree: ${physicalPath}`);
    }
  }
};

const ensurePrivateBackupRoot = function ensurePrivateBackupRoot(
  value,
  targetRepo,
  forbiddenPhysicalRoot = null,
) {
  const resolved = path.resolve(value);
  const targetBoundary = findGitWorktreeRoot(targetRepo) ?? path.resolve(targetRepo);
  const containingWorktree = findGitWorktreeRoot(resolved);

  if (isWithin(targetBoundary, resolved) || containingWorktree) {
    fail(`backup root must be outside Git worktrees; rejected ${resolved}`, 1);
  }

  const filesystemRoot = path.parse(resolved).root;
  const components = path.relative(filesystemRoot, resolved).split(path.sep).filter(Boolean);
  const originalCwd = process.cwd();
  const originalCwdSnapshot = capturePathSnapshot(originalCwd, "original working directory");
  const originalCwdStat = fs.statSync(originalCwd, { bigint: true });

  try {
    const filesystemRootSnapshot = capturePathSnapshot(filesystemRoot, "filesystem root");
    process.chdir(filesystemRoot);
    const filesystemRootStat = fs.statSync(".", { bigint: true });

    if (
      !filesystemRootStat.isDirectory() ||
      filesystemRootSnapshot.at(-1)?.identity !== statIdentity(filesystemRootStat)
    ) {
      throw new Error(`filesystem root identity changed while opening: ${filesystemRoot}`);
    }

    for (const component of components) {
      enterDirectory(component, {
        create: true,
        label: "backup root",
      });
    }

    const storageStat = fs.statSync(".", { bigint: true });
    fs.accessSync(".", fs.constants.R_OK | fs.constants.W_OK | fs.constants.X_OK);
    const pathSnapshot = capturePathSnapshot(resolved, "backup root");
    const leafStat = fs.lstatSync(resolved, { bigint: true });

    if (!sameIdentity(leafStat, storageStat)) {
      throw new Error(`backup root path identity changed while opening: ${resolved}`);
    }

    const storage = {
      forbiddenPhysicalRoot,
      originalCwd,
      originalCwdSnapshot,
      originalCwdStat,
      path: resolved,
      pathSnapshot,
      physicalPath: fs.realpathSync.native("."),
      stat: storageStat,
    };

    assertStorageCustody(storage, targetRepo);

    return storage;
  } catch (error) {
    try {
      process.chdir(originalCwd);
    } catch {
      // The original error remains authoritative.
    }

    fail(`backup root is not writable: ${resolved}: ${error.message}`, 1);
  }
};

const writeExclusiveFile = function writeExclusiveFile(
  name,
  { content, expectedHash, label, relativePath },
  taskOwnedFiles,
) {
  if (!name || [".", ".."].includes(name) || name.includes(path.sep)) {
    throw new Error(`${label} has an unsafe file segment: ${name}`);
  }

  const parentBefore = fs.statSync(".", { bigint: true });
  const destination = path.resolve(name);
  let descriptor;

  try {
    descriptor = fs.openSync(
      name,
      secureOpenFlags(fs.constants.O_RDWR | fs.constants.O_CREAT | fs.constants.O_EXCL, label),
      0o600,
    );
    const before = fs.fstatSync(descriptor, { bigint: true });
    const pathBefore = fs.lstatSync(name, { bigint: true });

    if (!before.isFile() || !sameIdentity(before, pathBefore) || before.size !== 0n) {
      throw new Error(`${label} destination identity was not exclusively created: ${name}`);
    }

    const observation = {
      identity: statIdentity(before),
      path: relativePath,
      sha256: sha256(Buffer.alloc(0)),
      size: 0,
    };

    taskOwnedFiles.set(relativePath, observation);
    testCheckpoint(label === "backup payload" ? "before-destination-write" : "");
    writeAndVerifyBackup(
      { descriptor, destination, before, parentBefore },
      { name, content, expectedHash, label },
      { sha256 },
    );
    observation.sha256 = expectedHash;
    observation.size = content.length;

    return observation;
  } finally {
    if (descriptor !== undefined) {
      fs.closeSync(descriptor);
    }
  }
};

const enterTrackedDirectory = function enterTrackedDirectory(
  name,
  relativePath,
  directoryObservations,
  directoryStack,
) {
  const entered = enterDirectory(name, {
    checkpoint: "after-backup-destination-chdir",
    create: true,
    label: "backup destination",
  });

  const identity = statIdentity(entered.stat);
  directoryStack.push({ identity, relativePath });

  const existing = directoryObservations.get(relativePath);

  if (existing && existing !== identity) {
    throw new Error(`backup directory identity changed: ${relativePath}`);
  }

  directoryObservations.set(relativePath, identity);
};

const ascendToBackupRoot = function ascendToBackupRoot(directoryStack, backup) {
  while (directoryStack.length > 1) {
    const currentWitness = directoryStack.at(-1);
    const current = fs.statSync(".", { bigint: true });

    if (statIdentity(current) !== currentWitness.identity) {
      throw new Error(`backup traversal identity changed: ${currentWitness.relativePath}`);
    }

    process.chdir("..");
    directoryStack.pop();
    const parentWitness = directoryStack.at(-1);
    const parent = fs.statSync(".", { bigint: true });

    if (statIdentity(parent) !== parentWitness.identity) {
      throw new Error(`backup parent identity changed: ${parentWitness.relativePath || "."}`);
    }
  }

  if (!sameIdentity(fs.statSync(".", { bigint: true }), backup.stat)) {
    throw new Error(`could not return to anchored backup root: ${backup.path}`);
  }
};

const scanAnchoredBackupTree = function scanAnchoredBackupTree() {
  const tree = { directories: new Map(), files: new Map() };

  const visit = function visit(relativeDirectory) {
    const parentStat = fs.statSync(".", { bigint: true });

    const entries = fs
      .readdirSync(".", { withFileTypes: true })
      .toSorted((left, right) => left.name.localeCompare(right.name));

    for (const entry of entries) {
      const relativePath = relativeDirectory ? `${relativeDirectory}/${entry.name}` : entry.name;
      const before = fs.lstatSync(entry.name, { bigint: true });

      if (before.isSymbolicLink()) {
        throw new Error(`backup reconciliation found symlink: ${relativePath}`);
      }

      if (before.isDirectory()) {
        const childPath = path.resolve(entry.name);
        process.chdir(entry.name);

        try {
          const current = fs.statSync(".", { bigint: true });
          const after = fs.lstatSync(childPath, { bigint: true });

          if (!sameIdentity(before, current) || !sameIdentity(after, current)) {
            throw new Error(`backup directory changed during reconciliation: ${relativePath}`);
          }

          tree.directories.set(relativePath, statIdentity(current));
          visit(relativePath);
        } finally {
          process.chdir("..");
        }

        if (!sameIdentity(parentStat, fs.statSync(".", { bigint: true }))) {
          throw new Error(`backup parent changed during reconciliation: ${relativeDirectory}`);
        }

        continue;
      }

      if (!before.isFile()) {
        throw new Error(`backup reconciliation found unsupported entry: ${relativePath}`);
      }

      let opened;

      try {
        opened = openStableRegularFile(path.resolve(entry.name), "backup reconciliation");
        const content = readStableDescriptor(opened, "backup reconciliation");
        const after = fs.fstatSync(opened.descriptor, { bigint: true });
        tree.files.set(relativePath, {
          identity: statIdentity(after),
          sha256: sha256(content),
          size: content.length,
        });
      } finally {
        if (opened?.descriptor !== undefined) {
          fs.closeSync(opened.descriptor);
        }
      }
    }
  };

  visit("");

  return tree;
};

const reconcileBackupTree = function reconcileBackupTree(directoryObservations, fileObservations) {
  const tree = scanAnchoredBackupTree();
  const expectedDirectories = [...directoryObservations.keys()].toSorted();
  const actualDirectories = [...tree.directories.keys()].toSorted();
  const expectedFiles = [...fileObservations.keys()].toSorted();
  const actualFiles = [...tree.files.keys()].toSorted();

  if (expectedDirectories.join("\n") !== actualDirectories.join("\n")) {
    throw new Error("backup directory set differs from recorded observations");
  }

  if (expectedFiles.join("\n") !== actualFiles.join("\n")) {
    throw new Error("backup file set differs from recorded observations");
  }

  for (const [relativePath, identity] of directoryObservations) {
    if (tree.directories.get(relativePath) !== identity) {
      throw new Error(`backup directory identity differs: ${relativePath}`);
    }
  }

  for (const [relativePath, expected] of fileObservations) {
    const actual = tree.files.get(relativePath);

    if (
      !actual ||
      ["identity", "size", "sha256"].some((field) => actual[field] !== expected[field])
    ) {
      throw new Error(`backup leaf differs from recorded observation: ${relativePath}`);
    }
  }
};

const scrubTaskOwnedFiles = function scrubTaskOwnedFiles(taskOwnedFiles) {
  const ownedIdentities = new Set(
    [...taskOwnedFiles.values()].map((observation) => observation.identity),
  );

  const sensitiveHashes = new Set(
    taskOwnedFiles
      .values()
      .filter((observation) => observation.size > 0)
      .map((observation) => observation.sha256),
  );

  const visit = function visit() {
    const parentStat = fs.statSync(".", { bigint: true });

    const entries = fs
      .readdirSync(".", { withFileTypes: true })
      .toSorted((left, right) => left.name.localeCompare(right.name));

    for (const entry of entries) {
      const before = fs.lstatSync(entry.name, { bigint: true });

      if (before.isSymbolicLink()) {
        continue;
      }

      if (before.isDirectory()) {
        const childPath = path.resolve(entry.name);
        process.chdir(entry.name);

        try {
          const current = fs.statSync(".", { bigint: true });

          if (
            !sameIdentity(before, current) ||
            !sameIdentity(current, fs.lstatSync(childPath, { bigint: true }))
          ) {
            throw new Error(`scrub directory identity changed: ${childPath}`);
          }

          visit();
        } finally {
          process.chdir("..");
        }

        if (!sameIdentity(parentStat, fs.statSync(".", { bigint: true }))) {
          throw new Error("scrub parent identity changed");
        }

        continue;
      }

      if (!before.isFile() || !ownedIdentities.has(statIdentity(before))) {
        continue;
      }

      let descriptor;

      try {
        descriptor = fs.openSync(entry.name, secureOpenFlags(fs.constants.O_RDWR, "backup scrub"));
        const opened = fs.fstatSync(descriptor, { bigint: true });

        if (!sameIdentity(before, opened)) {
          throw new Error("scrub leaf identity changed");
        }

        const zeroes = Buffer.alloc(64 * 1024);
        let position = 0;

        while (position < Number(opened.size)) {
          const length = Math.min(zeroes.length, Number(opened.size) - position);
          const written = fs.writeSync(descriptor, zeroes, 0, length, position);

          if (written === 0) {
            throw new Error("scrub made no write progress");
          }

          position += written;
        }

        fs.fsyncSync(descriptor);
        fs.ftruncateSync(descriptor, 0);
        fs.fsyncSync(descriptor);
        const scrubbed = fs.fstatSync(descriptor, { bigint: true });

        if (!sameIdentity(opened, scrubbed) || scrubbed.size !== 0n) {
          throw new Error("scrub verification failed");
        }
      } finally {
        if (descriptor !== undefined) {
          fs.closeSync(descriptor);
        }
      }

      const after = fs.lstatSync(entry.name, { bigint: true });

      if (!sameIdentity(before, after)) {
        throw new Error("scrub leaf changed before unlink");
      }

      fs.unlinkSync(entry.name);
    }
  };

  visit();
  const remaining = scanAnchoredBackupTree();

  for (const file of remaining.files.values()) {
    if (ownedIdentities.has(file.identity) || sensitiveHashes.has(file.sha256)) {
      throw new Error("sensitive task-owned payload remained after scrub");
    }
  }
};

const restoreOriginalWorkingDirectory = function restoreOriginalWorkingDirectory(storage) {
  process.chdir(storage.originalCwd);

  if (!sameIdentity(fs.statSync(".", { bigint: true }), storage.originalCwdStat)) {
    throw new Error("original working directory identity changed before restoration");
  }

  assertPathSnapshot(
    storage.originalCwd,
    storage.originalCwdSnapshot,
    "original working directory",
  );
};

const createBackup = function createBackup(
  storage,
  { prefix, storageLocatorRoot, mode, plan, repo },
) {
  let backupId;
  let backupDir;
  let backup;
  let result;
  let failure;
  const directoryObservations = new Map();
  const taskOwnedFiles = new Map();
  const directoryStack = [];

  try {
    testCheckpoint("before-backup-mkdtemp");
    assertStorageCustody(storage, repo);
    const temporaryPath = fs.mkdtempSync(`./${prefix}.${timestamp()}.`);
    backupId = path.basename(temporaryPath);
    enterDirectory(backupId, { label: "backup directory" });
    fs.chmodSync(".", 0o700);
    backupDir = path.join(storage.path, backupId);
    assertStorageCustody(storage, repo);
    const backupPathSnapshot = capturePathSnapshot(backupDir, "backup directory");
    const backupStat = fs.statSync(".", { bigint: true });

    if (!sameIdentity(backupStat, fs.lstatSync(backupDir, { bigint: true }))) {
      throw new Error(`backup directory path identity changed: ${backupDir}`);
    }

    backup = { id: backupId, path: backupDir, pathSnapshot: backupPathSnapshot, stat: backupStat };
    directoryStack.push({ identity: statIdentity(backupStat), relativePath: "" });

    for (const entry of plan) {
      assertStorageCustody(storage, repo);
      assertPathSnapshot(backupDir, backupPathSnapshot, "backup directory");
      revalidateSource(entry);
      const parts = entry.destination.split("/");
      const name = parts.pop();
      let relativeDirectory = "";

      try {
        for (const component of parts) {
          relativeDirectory = relativeDirectory ? `${relativeDirectory}/${component}` : component;
          enterTrackedDirectory(
            component,
            relativeDirectory,
            directoryObservations,
            directoryStack,
          );
        }

        writeExclusiveFile(
          name,
          {
            content: entry.content,
            expectedHash: entry.sha256,
            label: "backup payload",
            relativePath: entry.destination,
          },
          taskOwnedFiles,
        );
      } finally {
        ascendToBackupRoot(directoryStack, backup);
      }

      revalidateSource(entry);
      assertStorageCustody(storage, repo);
      assertPathSnapshot(backupDir, backupPathSnapshot, "backup directory");
    }

    testCheckpoint("before-pre-manifest-reconciliation");
    reconcileBackupTree(directoryObservations, taskOwnedFiles);
    assertStorageCustody(storage, repo);
    const storageLocator = toManifestPath(path.join(storageLocatorRoot, backupId));

    const manifestFiles = plan.map(({ destination, sha256: hash, size, source }) => ({
      destination,
      sha256: hash,
      size,
      source,
    }));

    const manifest = {
      schemaVersion: 1,
      mode,
      storagePolicy: "outside-git-worktree",
      backupId,
      storageLocator,
      fileCount: plan.length,
      files: manifestFiles,
    };

    const manifestContent = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`);
    writeExclusiveFile(
      manifestName,
      {
        content: manifestContent,
        expectedHash: sha256(manifestContent),
        label: "backup manifest",
        relativePath: manifestName,
      },
      taskOwnedFiles,
    );
    testCheckpoint("after-manifest-publication");
    reconcileBackupTree(directoryObservations, taskOwnedFiles);
    assertStorageCustody(storage, repo);
    assertPathSnapshot(backupDir, backupPathSnapshot, "backup directory");
    result = { backupDir, backupId, storageLocator };
  } catch (error) {
    failure = error;

    if (backup) {
      try {
        ascendToBackupRoot(directoryStack, backup);
        scrubTaskOwnedFiles(taskOwnedFiles);
      } catch (scrubError) {
        failure = new Error(`${error.message}; anchored scrub failed: ${scrubError.message}`);
      }
    }
  } finally {
    try {
      restoreOriginalWorkingDirectory(storage);
    } catch (restoreError) {
      failure ??= restoreError;
    }
  }

  if (failure) {
    fail(`Could not create complete backup: ${failure.message}`, 1);
  }

  return result;
};

const {
  backupRoot: requestedBackupRoot,
  backupRootAlias,
  codexHome,
  includePaths,
  repo,
} = parseArgs(process.argv.slice(2), { fail, usage: () => usage(manifestName) });

const memoriesDir = path.join(codexHome, "memories");
const exactMode = includePaths.length > 0;

requireReadableDirectory(repo, "repo path");

for (const file of includePaths) {
  requireReadableRegularFile(file, "--include");
}

if (!exactMode) {
  requireReadableDirectory(codexHome, "Codex home");
  requireReadableDirectory(memoriesDir, "legacy memories directory");
}

const backupRootCandidate = requestedBackupRoot ?? defaultBackupRoot(codexHome, fail);

rejectBackupRootWithinMemories(backupRootCandidate, memoriesDir);

const files = exactMode ? includePaths : walkRegularFiles(memoriesDir);

if (files.length === 0) {
  fail("No Codex memory files found to back up.", 1);
}

const plan = buildPlan(files, (file, index) => {
  if (exactMode) {
    return path.join(
      "exact-includes",
      `${String(index + 1).padStart(3, "0")}-${sanitizeSegment(path.basename(file))}`,
    );
  }

  const relative = path.relative(memoriesDir, file);

  if (!isWithin(memoriesDir, file)) {
    fail(`discovered memory escaped memories root: ${file}`, 1);
  }

  return path.join("memories", relative);
});

testCheckpoint("after-source-plan");

try {
  for (const entry of plan) {
    revalidateSource(entry);
  }
} catch (error) {
  fail(`source revalidation failed before backup-root creation: ${error.message}`, 1);
}

const backupStorage = ensurePrivateBackupRoot(backupRootCandidate, repo, memoriesDir);
const codexHomeIdentityHash = identityHash(codexHome);

const storageLocatorRoot = requestedBackupRoot
  ? path.join("external-root", backupRootAlias)
  : path.join("user-state", "agent-memory-curator-backups", "codex", codexHomeIdentityHash);

const backup = createBackup(backupStorage, {
  prefix: "memories.backup",
  storageLocatorRoot,
  mode: exactMode ? "exact" : "legacy",
  plan,
  repo,
});

output(`Backup created at ${backup.backupDir}`);

output(`Backup ID: ${backup.backupId}`);

output(`Backup storage root: ${backupStorage.path}`);

output(`Backup storage locator: ${backup.storageLocator}`);

output("Backup storage policy: outside-git-worktree");

output(`Backup mode: ${exactMode ? "exact" : "legacy"}`);

output(`Files backed up: ${plan.length}`);

output(`Exact includes backed up: ${exactMode ? plan.length : 0}`);

output(`Manifest: ${path.join(backup.backupDir, manifestName)}`);
