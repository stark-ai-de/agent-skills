import { sha256 } from "../lib/legacy-file-identity.mjs";
import { hasExactKeys } from "../lib/legacy-lineage-values.mjs";
import { markdownFacts } from "./legacy-reference-markdown.mjs";
import { expectedFiles } from "./legacy-reference-trust.mjs";

const sourceKeys = ["file", "heading", "startLine", "endLine", "sha256", "codeBlocks"];

const findSectionIndex = function findSectionIndex(headings, startLine) {
  return headings.findLastIndex(({ line }) => line <= Math.max(startLine, headings[0]?.line ?? 1));
};

const nextPartNumber = function nextPartNumber(partition, sectionNumber) {
  const partNumber = (partition.partsByHeading.get(sectionNumber) ?? 0) + 1;
  partition.partsByHeading.set(sectionNumber, partNumber);

  return partNumber;
};

const inspectSection = function inspectSection(entry, facts, partition, context) {
  const { label, errors } = context;
  const { startLine, endLine } = entry.source;

  if (startLine !== partition.nextLine) {
    errors.push(
      `${label}: coverage partition expected line ${partition.nextLine}, found ${startLine}`,
    );
  }

  const ownerIndex = findSectionIndex(facts.h2Headings, startLine);

  const owner = facts.h2Headings[Math.max(ownerIndex, 0)];

  if (!owner || entry.source.heading !== owner.text) {
    errors.push(`${label}: source heading does not match the owning locked H2`);
  }

  const nextHeading = facts.h2Headings[Math.max(ownerIndex, 0) + 1];

  if (nextHeading && nextHeading.line <= endLine) {
    errors.push(`${label}: one coverage unit must not cross an H2 boundary`);
  }

  const sectionNumber = Math.max(ownerIndex, 0) + 1;
  const partNumber = nextPartNumber(partition, sectionNumber);
  const expectedId = `legacy:${entry.source.file.replace(/\.md$/u, "")}:${String(sectionNumber).padStart(2, "0")}.${String(partNumber).padStart(2, "0")}`;
  const legacySinglePartId = expectedId.replace(/\.01$/u, "");

  if (entry.id !== expectedId && entry.id !== legacySinglePartId) {
    errors.push(`${label}: coverage ID must be ${expectedId}`);
  }

  partition.coveredHeadings.add(sectionNumber);
};

const inspectSourceSlice = function inspectSourceSlice(entry, facts, partition, context) {
  const { label, errors } = context;
  const { startLine, endLine } = entry.source;
  const sourceSlice = facts.slice(startLine, endLine);
  const sliceFacts = markdownFacts(sourceSlice, `${label}: locked source slice`, errors);

  if (!sliceFacts) {
    return null;
  }

  const sourceCodeBlocks = sliceFacts.codeBlocks;

  if (entry.source.sha256 !== sha256(sourceSlice)) {
    errors.push(`${label}: source sha256 does not match the locked line range`);
  }

  if (entry.source.codeBlocks !== sourceCodeBlocks) {
    errors.push(`${label}: source codeBlocks does not match the locked line range`);
  }

  if (sourceCodeBlocks > 1) {
    errors.push(`${label}: split the unit so each historical code example is reviewable`);
  }

  if (facts.boundaryInFence[startLine - 1] || facts.boundaryInFence[endLine]) {
    errors.push(`${label}: section boundary splits a Markdown code fence`);
  }

  partition.codeBlocks += sourceCodeBlocks;
  partition.nextLine = endLine + 1;

  return sourceCodeBlocks;
};

const validSourceRange = function validSourceRange(source, facts) {
  const { startLine, endLine } = source;

  return (
    Number.isInteger(startLine) &&
    Number.isInteger(endLine) &&
    startLine >= 1 &&
    endLine >= startLine &&
    endLine <= facts.lineCount
  );
};

export const inspectCoverageSource = function inspectCoverageSource(entry, label, context) {
  const { errors, sourceFacts, partitions } = context;

  if (!hasExactKeys(entry.source, sourceKeys)) {
    errors.push(`${label}: source must use the exact section schema`);

    return { sourceCodeBlocks: 0, skip: false };
  }

  const fileIndex = expectedFiles.indexOf(entry.source.file);
  const facts = sourceFacts.get(entry.source.file);
  const partition = partitions.get(entry.source.file);

  if (fileIndex === -1 || !facts || !partition) {
    errors.push(`${label}: source file is not one of the eight locked references`);

    return { sourceCodeBlocks: 0, skip: false };
  }

  if (fileIndex < context.previousFileIndex) {
    errors.push(`${label}: coverage units must follow locked source-file order`);
  }

  context.previousFileIndex = Math.max(context.previousFileIndex, fileIndex);

  if (!validSourceRange(entry.source, facts)) {
    errors.push(`${label}: source range must be valid locked line numbers`);

    return { sourceCodeBlocks: 0, skip: false };
  }

  inspectSection(entry, facts, partition, { label, errors });
  const sourceCodeBlocks = inspectSourceSlice(entry, facts, partition, { label, errors });

  return { sourceCodeBlocks: sourceCodeBlocks ?? 0, skip: sourceCodeBlocks === null };
};
