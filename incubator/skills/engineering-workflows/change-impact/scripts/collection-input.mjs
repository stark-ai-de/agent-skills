import { execFileSync } from "node:child_process";
import { relative, requireValue, text } from "./input-contract.mjs";

export const collectionGit =
  (root, environment) =>
  (args, encoding = "utf-8") =>
    execFileSync(
      "git",
      [
        "--no-lazy-fetch",
        "-c",
        "core.fsmonitor=false",
        "-c",
        "protocol.allow=never",
        "-C",
        root,
        ...args,
      ],
      {
        encoding,
        maxBuffer: 32 * 1024 * 1024,
        stdio: ["ignore", "pipe", "pipe"],
        timeout: 10_000,
        killSignal: "SIGKILL",
        env: environment(),
      },
    );

export const validateCollectedEvidence = (contracts, documents) => {
  for (const contract of contracts) {
    for (const evidence of contract.evidence) {
      relative(evidence.path);
      requireValue(["before", "after"].includes(evidence.side), "Invalid evidence side");
      text(evidence.quote, "evidence quote", 2000);
      requireValue(
        documents.get(evidence.path)?.[evidence.side]?.includes(evidence.quote),
        "Contract evidence is absent from the collected snapshot",
      );
    }
  }
};

export const contentOmission = (buffers, sensitive) => {
  if (
    buffers.some(
      (bytes) => bytes.includes(0) || !Buffer.from(bytes.toString("utf-8")).equals(bytes),
    )
  ) {
    return "binary";
  }

  return buffers.some((bytes) => sensitive(bytes.toString("utf-8"))) ? "sensitive-content" : null;
};

export const appendCandidateExcerpts = (
  item,
  content,
  { limits, candidates, omissions },
  { hash, digest },
) => {
  const { path: file } = item;
  const lines = content.split("\n");

  let context = "current";

  if (/(?:^|\/)(?:history|archive|changelog)(?:[/.]|$)/iu.test(file)) {
    context = "historical";
  } else if (/@generated|DO NOT EDIT|auto-generated/iu.test(content.slice(0, 1000))) {
    context = "generated";
  }

  for (let start = 0; start < lines.length; start += limits.chunkLines) {
    const excerpt = lines.slice(start, start + limits.chunkLines).join("\n");

    if (!excerpt.trim()) {
      continue;
    }

    if (candidates.length >= limits.maxCandidates || Buffer.byteLength(excerpt) > 8000) {
      omissions.push({
        path: file,
        startLine: start + 1,
        reason: candidates.length >= limits.maxCandidates ? "candidate-budget" : "long-lines",
      });
      continue;
    }

    const endLine = Math.min(start + limits.chunkLines, lines.length);
    candidates.push({
      id: digest([file, start + 1, endLine, item.after]).slice(0, 24),
      path: file,
      startLine: start + 1,
      endLine,
      fileHash: item.after,
      contentHash: hash(excerpt),
      content: excerpt,
      changed: item.before !== item.after,
      context,
    });
  }
};

export const enumerateCollectionPaths = (git, base, target, includePath) => {
  const baseModes = new Map();
  const targetModes = new Map();

  const tree = function tree(ref, modes) {
    return git(["ls-tree", "-rz", ref])
      .split("\0")
      .filter(Boolean)
      .map((entry) => {
        const tab = entry.indexOf("\t");
        const file = entry.slice(tab + 1);
        modes.set(file, entry.slice(0, 6));

        return file;
      });
  };

  const beforePaths = tree(base, baseModes);

  const afterPaths =
    target === "WORKTREE"
      ? git(["ls-files", "--cached", "--others", "--exclude-standard", "-z"])
          .split("\0")
          .filter(Boolean)
      : tree(target, targetModes);

  const paths = [...new Set([...beforePaths, ...afterPaths])].toSorted().filter(includePath);

  return { paths, baseModes, targetModes };
};
