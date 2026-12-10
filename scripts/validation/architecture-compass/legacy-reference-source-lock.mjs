import path from "node:path";

import { sha256 } from "../lib/legacy-file-identity.mjs";
import { hasExactKeys, isText } from "../lib/legacy-lineage-values.mjs";
import { toPosix } from "../lib/legacy-paths.mjs";
import { gitBlobId } from "./legacy-reference-content.mjs";
import { markdownFacts } from "./legacy-reference-markdown.mjs";
import {
  expectedCommit,
  expectedFiles,
  expectedSourceDirectory,
  expectedSourceHashes,
} from "./legacy-reference-trust.mjs";

const sourceKeys = ["repository", "commit", "directory", "permalink"];
const fileKeys = ["name", "blob", "sha256", "bytes", "lines", "h2Headings", "codeBlocks"];

const validateSourceIdentity = function validateSourceIdentity(source, label, errors) {
  if (hasExactKeys(source, sourceKeys)) {
    if (source.repository !== "https://github.com/stark-ai-de/agent-skills") {
      errors.push(`${label}: unexpected source repository`);
    }

    if (source.commit !== expectedCommit) {
      errors.push(`${label}: source commit must be the reviewed ${expectedCommit}`);
    }

    if (source.directory !== expectedSourceDirectory) {
      errors.push(`${label}: unexpected source directory`);
    }

    if (
      source.permalink !==
      `https://github.com/stark-ai-de/agent-skills/tree/${expectedCommit}/${expectedSourceDirectory}`
    ) {
      errors.push(`${label}: source permalink must be immutable`);
    }
  } else {
    errors.push(`${label}: source must use the exact schema`);
  }
};

const validateSourceHeader = function validateSourceHeader(sourceLock, context) {
  const { errors, label } = context;

  if (!hasExactKeys(sourceLock, ["schema", "source", "baselineDirectory", "files"])) {
    errors.push(
      `${label}: top level must contain exactly schema, source, baselineDirectory, and files`,
    );
  }

  if (sourceLock.schema !== 1) {
    errors.push(`${label}: schema must be 1`);
  }

  validateSourceIdentity(sourceLock.source, label, errors);

  const expectedBaseline = `skill-evals/architecture-compass/reference-baseline/${expectedCommit}`;
  const valid = sourceLock.baselineDirectory === expectedBaseline;

  if (!valid) {
    errors.push(`${label}: baselineDirectory must be ${expectedBaseline}`);
  }

  return valid;
};

const validateAnchor = function validateAnchor(entry, anchor, label, errors) {
  if (!/^[a-f0-9]{40}$/u.test(entry.blob ?? "")) {
    errors.push(`${label}: blob must be a Git SHA-1 object ID`);
  }

  if (!/^[a-f0-9]{64}$/u.test(entry.sha256 ?? "")) {
    errors.push(`${label}: sha256 must be a lowercase SHA-256 digest`);
  }

  if (entry.blob !== anchor.blob) {
    errors.push(`${label}: source blob must match the independent trust anchor`);
  }

  if (entry.sha256 !== anchor.sha256) {
    errors.push(`${label}: source SHA-256 must match the independent trust anchor`);
  }
};

const validateBaselineHashes = function validateBaselineHashes(entry, anchor, buffer, context) {
  const { errors, label } = context;

  if (gitBlobId(buffer) !== anchor.blob) {
    errors.push(`${label}: baseline blob does not match the independent trust anchor`);
  }

  if (sha256(buffer) !== anchor.sha256) {
    errors.push(`${label}: baseline SHA-256 does not match the independent trust anchor`);
  }

  if (entry.blob !== gitBlobId(buffer)) {
    errors.push(`${label}: Git blob hash does not match the baseline bytes`);
  }

  if (entry.sha256 !== sha256(buffer)) {
    errors.push(`${label}: SHA-256 does not match the baseline bytes`);
  }
};

const validateBaselineFacts = function validateBaselineFacts(entry, anchor, evidence, context) {
  const { buffer, facts } = evidence;
  const { errors, label } = context;

  validateBaselineHashes(entry, anchor, buffer, context);

  if (entry.bytes !== buffer.length) {
    errors.push(`${label}: byte count does not match the baseline`);
  }

  if (entry.lines !== facts.lineCount) {
    errors.push(`${label}: line count does not match the baseline`);
  }

  if (entry.h2Headings !== facts.h2Headings.length) {
    errors.push(`${label}: H2 heading count does not match the baseline`);
  }

  if (entry.codeBlocks !== facts.codeBlocks) {
    errors.push(`${label}: code-block count does not match the baseline`);
  }

  if (facts.boundaryInFence.at(-1)) {
    errors.push(`${label}: baseline contains an unclosed Markdown code fence`);
  }
};

const inspectBaseline = function inspectBaseline(entry, anchor, label, context) {
  const {
    errors,
    sourceLock,
    baselineDirectoryValid,
    root,
    readOptions,
    readRegularFile,
    resolveInside,
    sourceFacts,
  } = context;

  if (!baselineDirectoryValid) {
    return;
  }

  const baseline = resolveInside(root, path.join(sourceLock.baselineDirectory, entry.name));

  if (!baseline) {
    errors.push(`${label}: invalid baseline path`);

    return;
  }

  const buffer = readRegularFile(root, baseline, errors, readOptions);

  if (!buffer) {
    return;
  }

  const facts = markdownFacts(buffer, toPosix(path.relative(root, baseline)), errors);

  if (!facts) {
    return;
  }

  sourceFacts.set(entry.name, facts);
  validateBaselineFacts(entry, anchor, { buffer, facts }, { errors, label });
};

const inspectSourceEntry = function inspectSourceEntry(entry, label, context) {
  const { errors, seen } = context;

  if (!hasExactKeys(entry, fileKeys)) {
    errors.push(`${label}: must use the exact source-file schema`);

    return;
  }

  if (!isText(entry.name)) {
    errors.push(`${label}: name must be a string`);

    return;
  }

  if (seen.has(entry.name)) {
    errors.push(`${label}: duplicate source file ${entry.name}`);
  }

  seen.add(entry.name);

  if (!expectedFiles.includes(entry.name)) {
    errors.push(`${label}: unexpected source file ${JSON.stringify(entry.name)}`);

    return;
  }

  const anchor = expectedSourceHashes.get(entry.name);

  if (!anchor) {
    errors.push(`${label}: source file has no independent trust anchor`);

    return;
  }

  validateAnchor(entry, anchor, label, errors);

  inspectBaseline(entry, anchor, label, context);
};

export const validateSourceLock = function validateSourceLock(sourceLock, options) {
  const sourceFacts = new Map();

  if (!sourceLock) {
    return sourceFacts;
  }

  const label = toPosix(options.sourceLockRelative);
  const context = { ...options, sourceLock, sourceFacts, label, seen: new Set() };
  const baselineDirectoryValid = validateSourceHeader(sourceLock, context);

  if (!Array.isArray(sourceLock.files)) {
    options.errors.push(`${label}: files must be an array`);

    return sourceFacts;
  }

  const names = sourceLock.files.map((entry) => entry?.name);

  if (JSON.stringify(names) !== JSON.stringify(expectedFiles)) {
    options.errors.push(
      `${label}: files must be exactly the eight reviewed references in lexical order`,
    );
  }

  for (const [index, entry] of sourceLock.files.entries()) {
    inspectSourceEntry(entry, `${label}:files[${index}]`, { ...context, baselineDirectoryValid });
  }

  return sourceFacts;
};
