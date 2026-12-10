import { readText } from "./read-only-files.mjs";
import { categoriesFor } from "./scan-risk-lines.mjs";
import { redactedLine } from "./scan-redaction.mjs";

const appendFinding = function appendFinding(
  findings,
  description,
  { line, index, categories },
  profile,
) {
  findings.push({
    id: `${profile === "codex" ? "R" : "C"}-${String(findings.length + 1).padStart(3, "0")}`,
    ...description,
    line: index + 1,
    categories,
    redacted_line: redactedLine(line, profile !== "codex"),
  });
};

const scanLines = function scanLines(text, findings, description, { maxFindings, profile }) {
  const lines = text.split(/\r?\n/u);

  for (const [index, line] of lines.entries()) {
    const categories = categoriesFor(line, profile);

    if (categories.length === 0) {
      continue;
    }

    appendFinding(findings, description, { line, index, categories }, profile);

    if (findings.length >= maxFindings) {
      return true;
    }
  }

  return false;
};

const scanFile = function scanFile(file, state, options) {
  const description = { path: file, ...options.describeFile(file) };
  options.beforeFile?.(state.findings, description);

  if (state.findings.length >= options.maxFindings) {
    return true;
  }

  const text = readText(file);

  if (text === null) {
    return false;
  }

  state.filesScanned += 1;

  return scanLines(text, state.findings, description, options);
};

export const scanFiles = function scanFiles(files, options) {
  const state = { findings: [], filesScanned: 0, filesSkipped: 0, truncated: false };

  for (const file of files) {
    if (options.shouldSkip?.(file)) {
      state.filesSkipped += 1;
      continue;
    }

    state.truncated = scanFile(file, state, options);

    if (state.truncated) {
      break;
    }
  }

  return state;
};
