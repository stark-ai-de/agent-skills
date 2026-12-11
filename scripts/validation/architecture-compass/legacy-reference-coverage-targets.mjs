import { inspectVisibleMarkdownTarget } from "../lib/legacy-case-lineage.mjs";
import { hasExactKeys, isText } from "../lib/legacy-lineage-values.mjs";
import { normalizeMarker } from "./legacy-reference-content.mjs";
import { fencedCodeBlocks, markdownFacts, metadataValue } from "./legacy-reference-markdown.mjs";

const readTargetFacts = function readTargetFacts(target, file, context) {
  const { targetFacts, readRegularFile, root, errors, readOptions } = context;
  let facts = targetFacts.get(target.path);

  if (!facts) {
    const buffer = readRegularFile(root, file, errors, readOptions);

    if (!buffer) {
      return null;
    }

    const markdown = markdownFacts(buffer, target.path, errors);

    if (!markdown) {
      return null;
    }

    facts = { markdown, text: markdown.text };
    targetFacts.set(target.path, facts);
  }

  return facts;
};

const inspectLongTarget = function inspectLongTarget(target, facts, label, errors) {
  const status = metadataValue(facts.text, "Status");
  const variant = metadataValue(facts.text, "Variant");
  const canonicalVariant = metadataValue(facts.text, "Canonical variant");

  if (status !== "Accepted") {
    errors.push(`${label}: canonical Long target Status must be Accepted`);
  }

  if (variant !== "Long") {
    errors.push(`${label}: canonical Long target Variant must be Long`);
  }

  if (canonicalVariant !== "Long") {
    errors.push(`${label}: canonical Long target must declare Canonical variant: Long`);
  }

  return (
    status === "Accepted" &&
    variant === "Long" &&
    canonicalVariant === "Long" &&
    target.heading === "Decision"
  );
};

const inspectMarkers = function inspectMarkers(target, section, label, errors) {
  for (const marker of target.markers) {
    if (!isText(marker) || marker.length < 3) {
      errors.push(`${label}: markers must be strings of at least three characters`);
    } else if ((section.markerCounts.get(marker) ?? 0) === 0) {
      errors.push(`${label}: target section is missing marker ${JSON.stringify(marker)}`);
    }
  }
};

const isGuideExample = function isGuideExample(target, section) {
  return (
    target.path.endsWith(".guide.md") &&
    section.matches === 1 &&
    (/(?:^|\s)examples?(?:\s|$)/iu.test(target.heading) ||
      target.markers.some(
        (marker) =>
          isText(marker) &&
          fencedCodeBlocks(section.text).some((block) =>
            normalizeMarker(block).includes(normalizeMarker(marker)),
          ),
      ))
  );
};

const resolveTargetFile = function resolveTargetFile(target, label, context) {
  const { errors, root, resolveInside } = context;

  if (!hasExactKeys(target, ["path", "heading", "markers"])) {
    errors.push(`${label}: target must contain exactly path, heading, and markers`);

    return null;
  }

  if (
    !isText(target.path) ||
    !/^skills\/engineering-workflows\/architecture-compass\/references\/ac-adr-\d{3}-[a-z0-9-]+\.(?:long|guide)\.md$/u.test(
      target.path,
    )
  ) {
    errors.push(`${label}: target must be a suffixed Architecture Compass Long or Guide`);

    return null;
  }

  const isLong = target.path.endsWith(".long.md");

  if (isLong && target.heading !== "Decision") {
    errors.push(`${label}: canonical Long target heading must be Decision`);
  }

  const file = resolveInside(root, target.path);

  if (!file) {
    errors.push(`${label}: target path escapes the repository`);

    return null;
  }

  return { file, isLong };
};

const inspectTargetSection = function inspectTargetSection(target, facts, label, context) {
  const { errors, result } = context;

  if (!isText(target.heading) || target.heading.length === 0) {
    errors.push(`${label}: heading must be a non-empty string`);

    return;
  }

  const section = inspectVisibleMarkdownTarget(
    facts.text,
    target.heading,
    Array.isArray(target.markers) ? target.markers : [],
  );

  if (section.matches !== 1) {
    errors.push(
      `${label}: target heading ${JSON.stringify(target.heading)} must exist exactly once`,
    );
  }

  if (!Array.isArray(target.markers) || target.markers.length === 0) {
    errors.push(`${label}: markers must be a non-empty array`);

    return;
  }

  inspectMarkers(target, section, label, errors);

  if (isGuideExample(target, section)) {
    result.hasGuideExampleTarget = true;
  }
};

const inspectCoverageTarget = function inspectCoverageTarget(target, label, context, result) {
  const resolved = resolveTargetFile(target, label, context);

  if (!resolved) {
    return;
  }

  const facts = readTargetFacts(target, resolved.file, context);

  if (!facts) {
    return;
  }

  if (resolved.isLong && inspectLongTarget(target, facts, label, context.errors)) {
    result.hasAcceptedLongTarget = true;
  }

  inspectTargetSection(target, facts, label, { errors: context.errors, result });
};

export const inspectCoverageTargets = function inspectCoverageTargets(entry, label, context) {
  const result = { hasGuideExampleTarget: false, hasAcceptedLongTarget: false };

  for (const [index, target] of entry.targets.entries()) {
    inspectCoverageTarget(target, `${label}.targets[${index}]`, context, result);
  }

  return result;
};
