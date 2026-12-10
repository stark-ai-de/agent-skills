import fs from "node:fs";
import path from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import { hashBytes as digest } from "../../scripts/lib/canonical-json.mjs";

export const hasText = new Ajv2020().compile({ type: "string", pattern: "\\S" });

/** Hash authored payloads, not generated projections, dates, or captured evaluation output. */
export const snapshot = function snapshot(root) {
  const choices = ["skills", "incubator/skills"]
    .values()
    .map((base) => `${base}/engineering-workflows/architecture-zoom`)
    .filter((p) => fs.existsSync(path.join(root, p, "SKILL.md")))
    .toArray();

  if (choices.length !== 1) {
    throw new Error("Expected exactly one Architecture Zoom source");
  }

  const sources = [
    choices[0],
    "skills/engineering-workflows/architecture-compass",
    "skills/codex-operations/codex-spec-interviewer",
  ];

  const entries = [];

  const walk = (dir, prefix) => {
    for (const item of fs
      .readdirSync(dir, { withFileTypes: true })
      .toSorted((a, b) => a.name.localeCompare(b.name, "en"))) {
      const name = `${prefix}/${item.name}`;
      const full = path.join(dir, item.name);

      if (item.isSymbolicLink()) {
        throw new Error(`Unexpected payload symlink: ${name}`);
      }

      if (item.isDirectory()) {
        walk(full, name);
      } else if (item.isFile()) {
        entries.push([name, digest(fs.readFileSync(full))]);
      }
    }
  };
  // A candidate can move from incubator to public without changing its logical payload identity.

  for (const source of sources) {
    walk(path.join(root, source), path.basename(source));
  }

  const casesBytes = fs.readFileSync(path.join(root, "skill-evals/architecture-zoom/cases.json"));

  return {
    sourceFingerprint: digest(JSON.stringify(entries)),
    casesFingerprint: digest(casesBytes),
    cases: JSON.parse(casesBytes).cases,
  };
};

/** Evidence files must remain inside the submitted run directory, including through symlinks. */
export const readEvidence = function readEvidence(base, relative) {
  if (!hasText(relative) || path.isAbsolute(relative)) {
    throw new Error("Evidence needs a relative file path");
  }

  const safeBase = fs.realpathSync(base);
  const resolved = fs.realpathSync(path.resolve(safeBase, relative));
  const rel = path.relative(safeBase, resolved);

  if (rel === ".." || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) {
    throw new Error("Evidence escapes the run directory");
  }

  if (!fs.statSync(resolved).isFile()) {
    throw new Error("Evidence is not a regular file");
  }

  return fs.readFileSync(resolved);
};

export const artifactVerifier = (read, need) => {
  const evidenceDigests = new Set();

  return (artifact, label, unique = false) => {
    if (!artifact || !hasText(artifact.path) || !/^[a-f0-9]{64}$/u.test(artifact.sha256)) {
      need(false, `${label}: missing evidence path/digest`);

      return;
    }

    try {
      const bytes = read(artifact.path);
      need(
        bytes.length > 0 && digest(bytes) === artifact.sha256,
        `${label}: missing, empty or changed evidence`,
      );

      if (unique) {
        need(
          !evidenceDigests.has(artifact.sha256),
          `${label}: reused transcript instead of a separate observed run`,
        );
        evidenceDigests.add(artifact.sha256);
      }
    } catch (error) {
      need(false, `${label}: ${error.message}`);
    }
  };
};
