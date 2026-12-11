import { allowedDispositions } from "./legacy-lineage-dispositions.mjs";
import { canonicalEvidenceText } from "./legacy-lineage-normalization.mjs";
import { readTargetSection, validateTargetInput } from "./legacy-lineage-target-input.mjs";
import { validateTargetMarkers } from "./legacy-lineage-target-markers.mjs";
import { inspectTargetPolicy } from "./legacy-lineage-target-policy.mjs";
import { targetMarkerForms } from "./legacy-lineage-target-rendering.mjs";
import { fingerprintOccurrenceCountInForms } from "./legacy-lineage-visible-evidence.mjs";
import { matchesPolicyPath } from "./legacy-policy-witnesses.mjs";

const authorizeTarget = function authorizeTarget({ target, section, markers, policy }, context) {
  const { markersValid, authorizedMarkers } = markers;

  const {
    targetPolicy,
    duplicateTargetIdentity,
    allowedTarget,
    forbiddenTarget,
    runtimePolicyAtUse,
  } = policy;

  if (
    markersValid &&
    allowedTarget &&
    !forbiddenTarget &&
    !duplicateTargetIdentity &&
    runtimePolicyAtUse &&
    matchesPolicyPath(targetPolicy, context.runtimePolicy)
  ) {
    context.validatedRuntimeTargets.push({
      path: target.path,
      heading: target.heading,
      authorizedMarkers,
      sectionEnd: section.end,
      sectionStart: section.start,
    });
  }
};

const inspectTarget = function inspectTarget(target, label, seenTargets, context) {
  const { errors, root } = context;

  if (
    !validateTargetInput(target, label, {
      canonicalText: canonicalEvidenceText,
      errors,
      root,
      seenTargets,
    })
  ) {
    return;
  }

  const policy = inspectTargetPolicy(target, context);

  if (!policy) {
    return;
  }

  const section = readTargetSection(target, label, context);

  if (!section) {
    return;
  }

  const forms = targetMarkerForms(Buffer.from(section.content, "utf-8"), target.markers);

  const markers = validateTargetMarkers(target, forms, {
    canonicalFingerprint: context.canonicalFingerprint,
    canonicalText: canonicalEvidenceText,
    countOccurrences: fingerprintOccurrenceCountInForms,
    errors,
    fingerprints: context.materialFingerprints,
    label,
    variants: context.fingerprintVariants,
  });

  authorizeTarget({ target, section, markers, policy }, context);
};

export const inspectLineageTargets = function inspectLineageTargets(expectation, label, context) {
  if (!Array.isArray(expectation.targets)) {
    context.errors.push(`${label}: targets must be an array`);

    return;
  }

  if (allowedDispositions.has(expectation.outcome) && expectation.targets.length === 0) {
    context.errors.push(
      `${label}: every legacy expectation requires visible active target evidence`,
    );
  }

  const seenTargets = new Set();

  for (const [index, target] of expectation.targets.entries()) {
    inspectTarget(target, `${label}: targets[${index}]`, seenTargets, context);
  }
};
