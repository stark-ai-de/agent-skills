import { assessLineageManifest } from "./legacy-lineage-assessment.mjs";
import { prepareLineageContext } from "./legacy-lineage-context.mjs";
import { decodeUtf8, readLineageManifest } from "./legacy-lineage-manifest.mjs";
import { captureLineagePolicies } from "./legacy-lineage-policies.mjs";
import { legacySourceSegmentWidth } from "./legacy-lineage-leak-segments.mjs";
import { targetMarkerForms } from "./legacy-lineage-target-rendering.mjs";
import { fingerprintOccurrenceCountInForms } from "./legacy-lineage-visible-evidence.mjs";
import { canonicalEvidenceText } from "./legacy-lineage-normalization.mjs";
import { isText } from "./legacy-lineage-values.mjs";
import { decodeReferencesOutsideCodeSpans } from "./legacy-markdown-code-references.mjs";
import { closeReadWitnesses } from "./legacy-file-witnesses.mjs";
import { headingSectionRecords, materialUnits } from "./legacy-markdown-headings.mjs";

const finalizeErrors = function finalizeErrors(errors) {
  return [...new Set(errors)].toSorted();
};

const emptyLineageSummary = function emptyLineageSummary() {
  return {
    cases: 0,
    dispositions: { preserved: 0, adapted: 0, "explicitly-rejected": 0 },
    expectations: 0,
    sourceUnits: 0,
  };
};

export const extractLegacyMaterialUnits = function extractLegacyMaterialUnits(text) {
  const errors = [];
  const units = materialUnits("<inline>", text, errors);

  return { errors, units };
};

export const inspectVisibleMarkdownTarget = function inspectVisibleMarkdownTarget(
  text,
  heading,
  markers = [],
) {
  const sections = headingSectionRecords(text, heading);

  if (sections.length !== 1) {
    return { markerCounts: new Map(), matches: sections.length, text: "" };
  }

  const [section] = sections;
  const forms = targetMarkerForms(Buffer.from(section.rawContent, "utf-8"), markers);
  const markerCounts = new Map();

  for (const marker of markers) {
    if (!isText(marker)) {
      continue;
    }

    const normalizedMarkers = new Set(
      [canonicalEvidenceText(marker), canonicalEvidenceText(marker, { semantic: true })].filter(
        Boolean,
      ),
    );

    markerCounts.set(
      marker,
      Math.max(
        0,
        ...[...normalizedMarkers].map((normalizedMarker) =>
          fingerprintOccurrenceCountInForms(forms, normalizedMarker),
        ),
      ),
    );
  }

  return { markerCounts, matches: 1, text: section.rawContent };
};

export const canonicalMaterialFingerprint = function canonicalMaterialFingerprint(marker) {
  return canonicalEvidenceText(marker, { semantic: true }).replace(/^\s*-\s*/u, "");
};

const materialFingerprintVariants = function materialFingerprintVariants(marker) {
  return new Set(
    [
      canonicalEvidenceText(marker).replace(/^\s*-\s*/u, ""),
      canonicalMaterialFingerprint(marker),
    ].filter(Boolean),
  );
};

export const sourceMaterialFingerprints = function sourceMaterialFingerprints(marker) {
  if (!isText(marker)) {
    return [];
  }

  const rendered = decodeReferencesOutsideCodeSpans(marker, {
    stripMatchedCodeDelimiters: true,
  });

  const fingerprint = canonicalMaterialFingerprint(rendered);
  const payload = fingerprint.replace(/^(?:contains|not_contains):\s*/iu, "");

  return /[\p{L}\p{N}]/u.test(payload)
    ? [...materialFingerprintVariants(marker)].filter(
        (variant) => variant.length < legacySourceSegmentWidth,
      )
    : [];
};

export const validateLegacyCaseLineage = function validateLegacyCaseLineage(options) {
  const {
    root,
    manifestRelative,
    expectedSourceCommit,
    expectedSources,
    expectedBaselineDirectory,
    runtimeDirectory,
    activeTargetRoots,
    forbiddenEvidenceRoots,
    testOnlyReadPhaseHook = null,
  } = options;

  const errors = [];
  const directoryWitnesses = [];
  const readWitnesses = new Map();

  const context = {
    root,
    manifestRelative,
    expectedSourceCommit,
    expectedSources,
    expectedBaselineDirectory,
    runtimeDirectory,
    activeTargetRoots,
    forbiddenEvidenceRoots,
    testOnlyReadPhaseHook,
    errors,
    directoryWitnesses,
    readWitnesses,
  };

  Object.assign(context, prepareLineageContext(context, errors));
  const sealState = { closed: false };

  try {
    const policies = captureLineagePolicies(context);
    const manifestResult = readLineageManifest({ ...context, decodeUtf8 });

    if (!manifestResult) {
      closeReadWitnesses(readWitnesses, errors);
      sealState.closed = true;

      return { errors: finalizeErrors(errors), summary: emptyLineageSummary() };
    }

    const summary = assessLineageManifest({
      ...context,
      ...policies,
      canonicalFingerprint: canonicalMaterialFingerprint,
      decodeUtf8,
      fingerprintVariants: materialFingerprintVariants,
      manifest: manifestResult.manifest,
      manifestBytes: manifestResult.bytes,
      sealState,
      sourceFingerprints: sourceMaterialFingerprints,
    });

    return { errors: finalizeErrors(errors), summary };
  } finally {
    if (!sealState.closed) {
      closeReadWitnesses(readWitnesses, errors);
    }
  }
};
