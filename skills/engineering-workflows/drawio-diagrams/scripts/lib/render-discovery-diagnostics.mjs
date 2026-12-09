import fs from "node:fs";
import { displayCommand } from "./render-command.mjs";
import { safeDiagnostic } from "./render-command-diagnostics.mjs";

const reportMissingCandidate = function reportMissingCandidate(candidates) {
  console.error(
    "No usable draw.io candidate was found. Open the .drawio file manually or use a raw export.",
  );

  const diagnostics = candidates
    .flatMap((candidate) =>
      (candidate.diagnostics || []).map((diagnostic) => safeDiagnostic(diagnostic)),
    )
    .filter(Boolean)
    .slice(0, 6);

  if (diagnostics.length) {
    console.error(`Capability diagnostics: ${diagnostics.join("; ")}`);
  }
};

const reportRejectedCandidate = function reportRejectedCandidate(candidate) {
  const reasons = candidate.wrapperReasons?.length
    ? ` (${candidate.wrapperReasons.join(", ")})`
    : "";

  console.error(
    `Transactional rendering rejected the selected draw.io candidate${reasons}; use a raw/manual export plus validation on this platform.`,
  );
};

export const reportUnavailableRenderer = function reportUnavailableRenderer(
  { selected, candidates },
  available,
  supportsAnchoring,
) {
  if (selected) {
    reportRejectedCandidate(selected);
  } else {
    reportMissingCandidate(candidates);
  }

  const rawCandidates = candidates.filter(
    (candidate) => available(candidate) && !supportsAnchoring(candidate),
  );

  if (rawCandidates.length) {
    const commands = rawCandidates
      .slice(0, 3)
      .map((candidate) => displayCommand(candidate.command));

    console.error(`Raw/manual candidates retained: ${commands.join(", ")}`);
  }
};

export const unavailableSmoke = function unavailableSmoke(candidate, available) {
  let status = "rejected";
  let diagnostic = "version probe did not establish a usable draw.io executable";

  if (!candidate?.executable || candidate.stale) {
    status = "missing";
    diagnostic = "candidate is unavailable for format smoke";
  } else if (available) {
    status = "indeterminate";
    diagnostic =
      "candidate is retained for raw/manual export; transactional format smoke was not attempted";
  }

  return {
    available: false,
    status,
    attempted: false,
    formats: { png: null, svg: null },
    diagnostics: [diagnostic],
  };
};

export const cleanSmokeArtifacts = (temporaryDirectory, result) => {
  if (temporaryDirectory) {
    try {
      fs.rmSync(temporaryDirectory, { recursive: true, force: true });
    } catch (error) {
      result.available = false;
      result.status = "indeterminate";
      result.diagnostics.push(
        "temporary format smoke artifacts could not be removed",
        error.message,
      );
    }
  }
};
