import { collectDocuments } from "./collection-documents.mjs";
import { inScope, readWorktreeFile } from "./worktree-file.mjs";
import fs from "node:fs";
import { collectionGit, enumerateCollectionPaths, validateCollectedEvidence } from "./collection-input.mjs";
import { createHash } from "node:crypto";

import { integer, relative, requireValue, text } from "./input-contract.mjs";

const hash = (value) => createHash("sha256").update(value).digest("hex");
export const digest = (value) => hash(JSON.stringify(value));

const inheritedGitLocations = new Set([
  "GIT_DIR",
  "GIT_WORK_TREE",
  "GIT_INDEX_FILE",
  "GIT_OBJECT_DIRECTORY",
  "GIT_ALTERNATE_OBJECT_DIRECTORIES",
  "GIT_COMMON_DIR",
  "GIT_NAMESPACE",
  "GIT_CEILING_DIRECTORIES",
  "GIT_DISCOVERY_ACROSS_FILESYSTEM",
]);

export const gitSubprocessEnv = function gitSubprocessEnv(overrides = {}, env = process.env) {
  return {
    ...Object.fromEntries(Object.entries(env).filter(([name]) => !inheritedGitLocations.has(name))),
    ...overrides,
  };
};

export const sensitive = function sensitive(content) {
  return /-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----|(?-i:\b)(?:sk[-_]|ts_|jv_live_)[a-zA-Z0-9_-]{20,}|(?-i:\b)(?:ghp_|github_pat_)[a-zA-Z0-9_]{20,}|(?-i:\b)AKIA[A-Z0-9]{16}|["']?(?-i:\b)(?:api[_-]?key|secret|password|access[_-]?token|token)["']?\s*[:=]\s*["']?[a-zA-Z0-9_+/.=-]{16,}|(?-i:\b)Bearer\s+[a-zA-Z0-9_.-]{16,}/iu.test(
    content,
  );
};

const validateContracts = (contracts) => {
  requireValue(
    Array.isArray(contracts) && contracts.length > 0 && contracts.length <= 8,
    "Provide one to eight source-backed contracts",
  );
  const ids = new Set();

  for (const contract of contracts) {
    text(contract.id, "contract id", 80);
    requireValue(
      /^[a-zA-Z0-9_-]+$/u.test(contract.id) && !ids.has(contract.id),
      "Invalid or duplicate contract id",
    );
    ids.add(contract.id);
    text(contract.before, "before contract");
    text(contract.after, "after contract");
    requireValue(!sensitive(contract.before + contract.after), "Sensitive contract content");
    requireValue(
      Array.isArray(contract.evidence) &&
        contract.evidence.some((e) => e.side === "before") &&
        contract.evidence.some((e) => e.side === "after"),
      "Contracts need before and after evidence",
    );
  }
};

const collectionReader = ({ root, git, base, target, baseModes, targetModes, limits }) => (file, side) => {
  const ref = side === "before" ? base : target;
  const modes = side === "before" ? baseModes : targetModes;

  if (ref !== "WORKTREE") {
    if (!modes.has(file)) {
      return null;
    }

    if (!modes.get(file).startsWith("100")) {
      throw new Error("non-regular-file");
    }

    const size = Number(git(["cat-file", "-s", `${ref}:${file}`]).trim());

    if (size > limits.maxFileBytes) {
      throw new Error("large-file");
    }

    return git(["cat-file", "blob", `${ref}:${file}`], null);
  }

  return readWorktreeFile(root, file, limits.maxFileBytes);
};

export const collect = function collect(input) {
  requireValue(Object(input) === input, "Expected collection request");
  const root = fs.realpathSync(text(input.root, "repository root"));

  const git = collectionGit(root, () => gitSubprocessEnv({
    GIT_NO_LAZY_FETCH: "1",
    GIT_OPTIONAL_LOCKS: "0",
    GIT_TERMINAL_PROMPT: "0",
  }));

  requireValue(
    fs.realpathSync(git(["rev-parse", "--show-toplevel"]).trim()) === root,
    "root must be the repository top-level",
  );

  const revision = function revision(ref) {
    text(ref, "revision", 256);
    requireValue(!ref.startsWith("-"), "Invalid revision");

    return git(["rev-parse", "--verify", `${ref}^{commit}`]).trim();
  };

  const base = revision(input.base);
  const target = input.head && input.head !== "WORKTREE" ? revision(input.head) : "WORKTREE";
  const head = revision(target === "WORKTREE" ? "HEAD" : target);
  const suppliedScopes = input.scope ?? ["."];
  requireValue(
    Array.isArray(suppliedScopes) && suppliedScopes.length > 0 && suppliedScopes.length <= 32,
    "Invalid scope",
  );
  const scopes = suppliedScopes.map(relative);

  const requestedLimits = input.limits ?? {};

  const limits = {
    maxFiles: integer(requestedLimits.maxFiles, 500, 2000),
    maxFileBytes: integer(requestedLimits.maxFileBytes, 65_536, 262_144),
    maxTotalBytes: integer(requestedLimits.maxTotalBytes, 1_048_576, 8_388_608),
    maxCandidates: integer(requestedLimits.maxCandidates, 400, 2000),
    chunkLines: integer(requestedLimits.chunkLines, 40, 120),
  };

  const { contracts } = input;
  validateContracts(contracts);

  const { paths, baseModes, targetModes } = enumerateCollectionPaths(
    git, base, target, (file) => inScope(file, scopes),
  );

  const read = collectionReader({ root, git, base, target, baseModes, targetModes, limits });

  const { manifest, omissions, candidates, documents, totalBytes } =
    collectDocuments(paths, read, limits, { hash, digest, sensitive });

  validateCollectedEvidence(contracts, documents);

  const options = { root, base, head: target, scope: scopes, contracts, limits };

  const snapshot = {
    base,
    head,
    target,
    digest: digest({ base, head, target, scopes, limits, manifest }),
    manifest,
  };

  return {
    schemaVersion: 1,
    options,
    snapshot,
    contracts,
    candidates,
    coverage: {
      enumeratedFiles: paths.length,
      collectedFiles: documents.size,
      candidates: candidates.length,
      bytes: totalBytes,
      omissions,
    },
  };
};

export const verifyPacket = function verifyPacket(packet) {
  requireValue(packet?.schemaVersion === 1 && packet.options, "Invalid collection packet");
  const current = collect(packet.options);
  requireValue(
    digest(current) === digest(packet),
    "Snapshot or packet changed; recollect before continuing",
  );

  return current;
};
