import { git } from "./git.mjs";
import { hash } from "./content-identity.mjs";
import * as fs from "node:fs/promises";
import path from "node:path";
import { inside, object, string, requireThat } from "./knowledge-input.mjs";
import { noLinks, readJson } from "./state.mjs";

const allowed = function allowed(g, file) {
  return (
    !path.isAbsolute(file) &&
    !file.split("/").includes("..") &&
    g.include.some((pattern) => path.matchesGlob(file, pattern)) &&
    !g.exclude.some((pattern) => path.matchesGlob(file, pattern)) &&
    !file.split("/").some((part) => /^\.(?:env|git|aws|ssh)(?:\.|$)/u.test(part)) &&
    !/\.(?:pem|key|p12|pfx)$/iu.test(file)
  );
};

export const selectCodeRepository = async (p, selection) => {
  requireThat(
    p.codeRecords && p.kinds.includes("code-record"),
    "code_policy",
    "No adopted code-record grant.",
  );
  object(selection, ["repoId", "file", "symbol", "startLine", "endLine"]);

  for (const key of ["repoId", "file", "symbol"]) {
    string(selection[key]);
  }

  const g = p.codeRecords;
  requireThat(
    allowed(g, selection.file),
    "code_scope",
    "Code source is outside the adopted file scope.",
  );
  const registry = await readJson(g.registryFile);
  requireThat(
    registry.schemaVersion === 1 && Array.isArray(registry.projects),
    "code_registry",
    "Unsupported repository registry.",
  );
  const matches = registry.projects.filter((r) => r.id === selection.repoId);
  requireThat(
    matches.length === 1,
    "code_registry",
    "Repository identity is missing or ambiguous.",
  );
  const [repo] = matches;
  requireThat(
    g.roots.some((root) => {
      const rel = path.relative(root, repo.path);

      return rel !== ".." && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
    }),
    "code_scope",
    "Repository is outside the adopted roots.",
  );

  return repo;
};

export const readCodeSource = async (root, relativeFile, maxBytes) => {
  await noLinks(root);
  const file = inside(root, path.join(root, relativeFile));
  await noLinks(file);

  let bytes;

  try {
    const stat = await fs.stat(file);
    requireThat(
      stat.isFile() && stat.size <= Math.min(maxBytes ?? 16 * 1024 * 1024, 1024 * 1024),
      "code_source",
      "Code source exceeds the regular-file bound.",
    );
    bytes = await fs.readFile(file);
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }

    bytes = null;
  }

  return { file, bytes };
};

export const validateCodeLineRange = (selection) => {
  requireThat(
    Number.isInteger(selection.startLine) &&
      Number.isInteger(selection.endLine) &&
      selection.startLine >= 1 &&
      selection.endLine >= selection.startLine &&
      selection.endLine - selection.startLine <= 500,
    "code_lines",
    "Invalid or oversized code line range.",
  );
};

export const committedCodeRevision = async (root, file, fileHash) => {
  const revisionResult = await git(root, ["rev-parse", "HEAD"]);
  const revision = revisionResult.trim();
  let committed = false;

  try {
    committed =
      hash(await git(root, ["show", `${revision}:${file}`], { bytes: true })) ===
      fileHash;
  } catch {
    /* Untracked and newly staged sources are local drafts. */
  }

  return committed ? revision : null;
};

export const missingCodeSource = (base) => ({
    ...base,
    startLine: null,
    endLine: null,
    fileHash: null,
    excerptHash: null,
    revision: null,
    sourceMode: "missing",
    lifecycle: "retired",
});
