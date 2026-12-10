import { excluded } from "./worktree-file.mjs";
import { relative } from "./input-contract.mjs";
import { appendCandidateExcerpts, contentOmission } from "./collection-input.mjs";

const eligibleReader = (read, limits) => {
  let eligibleFiles = 0;

  return (file) => {
    let reason;

    try {
      relative(file);
      reason = excluded(file);
    } catch {
      reason = "unsupported-path";
    }

    const eligible = !reason;

    if (eligible && eligibleFiles >= limits.maxFiles) {
      reason = "file-budget";
    }

    eligibleFiles += Number(eligible);

    let after;
    let before;

    if (!reason) {
      try {
        before = read(file, "before");
        after = read(file, "after");
      } catch (error) {
        const known = ["non-regular-file", "large-file", "symlink", "external-path"];
        reason = known.includes(error.message) ? error.message : "unreadable-or-changing";
      }
    }

    return { before, after, reason };
  };
};

const recordDocument = ({ file, before, after, item }, output, limits, totalBytes) => {
  const buffers = [before, after].filter(Boolean);
  const bytes = buffers.reduce((sum, buffer) => sum + buffer.length, 0);

  const omission = contentOmission(buffers, output.sensitive) ||
    (totalBytes + bytes > limits.maxTotalBytes ? "byte-budget" : null);

  if (omission) {
    output.omissions.push({ path: file, reason: omission });

    return 0;
  }

  output.documents.set(file, { before: before?.toString("utf-8"), after: after?.toString("utf-8") });

  if (after) {
    appendCandidateExcerpts(item, after.toString("utf-8"), { limits, ...output }, output);
  }

  return bytes;
};

export const collectDocuments = (paths, read, limits, { hash, digest, sensitive }) => {
  const manifest = [];
  const omissions = [];
  const candidates = [];
  const documents = new Map();
  const output = { omissions, candidates, documents, hash, digest, sensitive };
  let totalBytes = 0;

  const readEligible = eligibleReader(read, limits);

  for (const file of paths) {
    const { before, after, reason } = readEligible(file);

    if (reason) {
      manifest.push({ path: file, excluded: reason });
      omissions.push({ path: file, reason });
      continue;
    }

    const item = {
      path: file,
      before: before ? hash(before) : null,
      after: after ? hash(after) : null,
    };

    manifest.push(item);
    totalBytes += recordDocument({ file, before, after, item }, output, limits, totalBytes);
  }

  return { manifest, omissions, candidates, documents, totalBytes };
};
