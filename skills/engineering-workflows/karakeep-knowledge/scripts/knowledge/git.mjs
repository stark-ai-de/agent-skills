import { execFile } from "node:child_process";
import { promisify } from "node:util";
import * as fs from "node:fs/promises";
import path from "node:path";
import { requireThat, KnowledgeError } from "./knowledge-input.mjs";
import { hash, identity } from "./content-identity.mjs";
import { noLinks } from "./state.mjs";

const execute = promisify(execFile);
let localEnvNames;

const gitEnvironment = async function gitEnvironment() {
  // Git defines the repository selectors. Query with no inherited Git settings,
  // then remove only local selectors from the real invocation (retain SSH/auth).
  localEnvNames ??= execute("git", ["rev-parse", "--local-env-vars"], {
    encoding: "utf-8",
    timeout: 45_000,
    env: Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_"))),
  }).then(({ stdout }) => stdout.trim().split(/\s+/u));
  const selectors = new Set(await localEnvNames);
  const inherited = { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_OPTIONAL_LOCKS: "0" };

  return Object.fromEntries(
    Object.entries(inherited).filter(
      ([name]) => !selectors.has(name) && !/^GIT_CONFIG_(?:KEY|VALUE)_\d+$/u.test(name),
    ),
  );
};

export const git = async function git(root, args, { bytes = false } = {}) {
  try {
    const { stdout } = await execute("git", ["-C", root, ...args], {
      encoding: bytes ? "buffer" : "utf-8",
      maxBuffer: 128 * 1024 * 1024,
      timeout: 45_000,
      env: await gitEnvironment(),
    });

    return stdout;
  } catch {
    throw new KnowledgeError(
      "git",
      "Git source verification failed; inspect the selected repository and existing authentication.",
    );
  }
};

export const eligible = function eligible(p, file) {
  return (
    !path.isAbsolute(file) &&
    !file.split("/").includes("..") &&
    p.repo.include.some((g) => path.matchesGlob(file, g)) &&
    !p.repo.exclude.some((g) => path.matchesGlob(file, g))
  );
};

export const repository = async function repository(root, p) {
  const topLevel = await git(root, ["rev-parse", "--show-toplevel"]);
  const actual = topLevel.trim();
  requireThat(path.resolve(root) === actual, "repository", "Pass the repository root explicitly.");

  const remote = await git(root, ["remote", "get-url", p.repo.remoteName]);
  requireThat(
    remote.trim() === p.repo.remote,
    "repository",
    "Repository remote differs from the approved policy.",
  );

  return actual;
};

export const localFingerprints = async function localFingerprints(root, p) {
  await repository(root, p);

  const listed = await git(root, ["ls-files", "-z", "--cached", "--others", "--exclude-standard"]);
  const files = [...new Set(listed.split("\0").filter(Boolean))];

  const selected = files.filter((file) => eligible(p, file)).toSorted();

  const entries = await Array.fromAsync(selected, async (file) => {
    const full = path.join(root, file);

    try {
      await noLinks(full);
      const stat = await fs.lstat(full);
      requireThat(
        stat.isFile() && stat.size <= p.maxContentBytes,
        "source_size",
        "Knowledge document is not a supported bounded file.",
      );

      return [file, hash(await fs.readFile(full))];
    } catch (error) {
      if (error.code !== "ENOENT") {
        throw error;
      }

      return [file, "deleted"];
    }
  });

  return Object.fromEntries(entries);
};

const canonicalRevision = async function canonicalRevision(root, p, checkpoint) {
  const remote = await git(root, ["ls-remote", "--symref", p.repo.remoteName, "HEAD"]);
  const ref = remote.match(/^ref: refs\/heads\/(?<branch>.+)\tHEAD$/mu);
  const oid = remote.match(/^(?<revision>[a-f0-9]{40,64})\tHEAD$/mu);
  requireThat(
    ref?.groups.branch === p.repo.branch && oid,
    "canonical",
    "Remote default branch differs from the approved source.",
  );
  const { revision } = oid.groups;

  try {
    await git(root, ["cat-file", "-e", `${revision}^{commit}`]);
  } catch {
    await git(root, ["fetch", "--no-tags", p.repo.remoteName, p.repo.branch]);
    await git(root, ["cat-file", "-e", `${revision}^{commit}`]);
  }

  if (checkpoint?.revision) {
    await git(root, ["merge-base", "--is-ancestor", checkpoint.revision, revision]);
  }

  return revision;
};

const canonicalDocuments = async function canonicalDocuments(root, p, revision) {
  const tree = await git(root, ["ls-tree", "-r", "-z", revision]);
  const rows = tree
    .split("\0")
    .filter(Boolean)
    .map((row) => row.split("\t"));
  const selected = rows.filter(([, file]) => eligible(p, file));

  return Array.fromAsync(selected, async ([meta, file]) => {
    requireThat(
      meta.startsWith("100"),
      "source_type",
      "An eligible canonical document is a symlink or unsupported Git object.",
    );
    const bytes = await git(root, ["show", `${revision}:${file}`], { bytes: true });
    let text;

    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      throw new KnowledgeError("source_type", "Canonical knowledge must be UTF-8 text.");
    }

    requireThat(
      Buffer.byteLength(text) <= p.maxContentBytes,
      "source_size",
      "Canonical document exceeds the configured content bound.",
    );

    return {
      key: identity("document", p.repo.id, file, "canonical"),
      kind: "document",
      channel: "canonical",
      path: file,
      revision,
      text,
      contentHash: hash(text),
    };
  });
};

export const snapshot = async function snapshot(root, p, { offline = false, checkpoint } = {}) {
  if (p.scope === "collection") {
    return {
      root: null,
      canonical: null,
      workContext: null,
      local: {},
      documents: [],
      verified: false,
    };
  }

  await repository(root, p);

  const revision = offline ? null : await canonicalRevision(root, p, checkpoint);
  const verified = !offline;

  const [head, branch] = [
    await git(root, ["rev-parse", "HEAD"]),
    await git(root, ["branch", "--show-current"]),
  ].map((value) => value.trim());

  const workContext = p.repo.workContext || branch || `detached:${head}`;
  const documents = revision ? await canonicalDocuments(root, p, revision) : [];

  const local = await localFingerprints(root, p);

  const present = Object.entries(local).filter(([, fingerprint]) => fingerprint !== "deleted");

  await Array.fromAsync(present, async ([file, fingerprint]) => {
    const bytes = await fs.readFile(path.join(root, file));
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    requireThat(
      hash(bytes) === fingerprint,
      "changed_input",
      "A local document changed during inspection.",
    );
    const canonical = documents.find((d) => d.path === file && d.channel === "canonical");

    if (!canonical || canonical.contentHash !== fingerprint) {
      documents.push({
        key: identity("document", p.repo.id, file, "draft", workContext),
        kind: "document",
        channel: "draft",
        path: file,
        revision: head,
        workContext,
        text,
        contentHash: fingerprint,
      });
    }
  });

  return { root: path.resolve(root), canonical: revision, workContext, local, documents, verified };
};
