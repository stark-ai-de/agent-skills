import { assetUsesFromBlock } from "./audit-asset-uses.mjs";
import { isLocalAsset, stripQueryHash } from "./audit-paths.mjs";
import { markdownCode } from "./audit-format.mjs";

const motionStateForUse = function motionStateForUse(use, assetStates) {
  if (!isLocalAsset(use.ref)) {
    return {
      status: "unverified",
      reason: "remote or embedded candidate was not fetched",
      display: `${use.role} candidate`,
    };
  }

  const ref = stripQueryHash(use.ref);

  return (
    assetStates.get(ref) || {
      status: "unverified",
      reason: "local candidate was not resolved",
      display: `${use.role} candidate`,
    }
  );
};

const reportCandidateProblems = function reportCandidateProblems(block, evaluated, findings) {
  const reported = new Set();

  for (const entry of evaluated) {
    if (!["invalid", "unverified"].includes(entry.state.status)) {
      continue;
    }

    const key = `${entry.role}\u0000${entry.state.display}\u0000${entry.state.reason}`;

    if (reported.has(key)) {
      continue;
    }

    reported.add(key);
    const display = markdownCode(entry.state.display);

    const disposition =
      entry.state.status === "unverified" ? "readiness is unverified" : "is invalid";

    findings.push(
      `line ${block.line}: ${entry.role} ${display} ${disposition} (${entry.state.reason})`,
    );
  }
};

const reportFallbacks = function reportFallbacks(block, evaluated, findings) {
  const fallbacks = evaluated.filter(({ role }) => role === "fallback");
  const finalFallback = fallbacks.at(-1);

  if (finalFallback) {
    if (finalFallback.index !== evaluated.length - 1) {
      findings.push(
        `line ${block.line}: final <img> fallback must follow every <source> candidate`,
      );
    }

    for (const fallback of fallbacks) {
      if (fallback.state.status !== "static") {
        findings.push(
          `line ${block.line}: final <img> fallback ${markdownCode(fallback.state.display)} was not verified static`,
        );
      }
    }
  } else {
    findings.push(`line ${block.line}: picture is missing a final <img> fallback`);
  }
};

const reportReducedMotion = function reportReducedMotion(block, evaluated, animated, findings) {
  if (animated.length === 0) {
    return;
  }

  const reduced = evaluated.filter(({ role }) => role === "reduced-motion");

  if (reduced.length === 0) {
    findings.push(`line ${block.line}: verified animated source without a reduced-motion source`);

    return;
  }

  const staticReduced = reduced.filter(({ state }) => state.status === "static");

  for (const animatedEntry of animated) {
    if (!staticReduced.some(({ index }) => index < animatedEntry.index)) {
      findings.push(
        `line ${block.line}: verified-static reduced-motion source must precede animated candidate ${markdownCode(animatedEntry.state.display)}`,
      );
    }
  }

  for (const entry of reduced) {
    if (entry.state.status === "animated") {
      findings.push(
        `line ${block.line}: reduced-motion source ${markdownCode(entry.state.display)} is animated`,
      );
    }
  }

  if (staticReduced.length === 0) {
    findings.push(`line ${block.line}: no reduced-motion source was verified static`);
  }
};

export const motionReadinessFindings = function motionReadinessFindings(blocks, assetStates) {
  const findings = [];

  for (const block of blocks) {
    if (block.type === "img in picture") {
      continue;
    }

    const evaluated = assetUsesFromBlock(block)
      .filter(({ eligible }) => eligible !== false)
      .map((use, index) => ({ ...use, index, state: motionStateForUse(use, assetStates) }));

    if (evaluated.length === 0) {
      continue;
    }

    reportCandidateProblems(block, evaluated, findings);

    const animated = evaluated.filter(
      ({ role, state }) => role !== "reduced-motion" && state.status === "animated",
    );

    if (block.type === "picture") {
      reportFallbacks(block, evaluated, findings);
    }

    reportReducedMotion(block, evaluated, animated, findings);
  }

  return findings;
};
