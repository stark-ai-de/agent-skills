import { buildIsolated, compareArchiveBuilds } from "../lib/release-reproducibility-build.mjs";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import Ajv2020 from "ajv/dist/2020.js";

import {
  assertEvidenceHashes,
  SOURCE_TREE_HASH_RECIPE,
  sourceTreeSha256,
} from "../lib/release-input-digest.mjs";
import { createReleaseSubject } from "../lib/release-subject.mjs";
import {
  writeReleaseSubjects,
  writeReleaseSubjectMetadata,
  writeSubjectOutputs,
  writeSubjectReport,
} from "../lib/release-reproducibility-output.mjs";
import { pluginIdentity } from "../lib/release-descriptor.mjs";
import { buildEvidence } from "../lib/release-reproducibility-evidence.mjs";

const writeStderr = function writeStderr(lines) {
  fs.writeSync(process.stderr.fd, `${lines.join("\n")}\n`);
};

const parseArgs = function parseArgs(argv) {
  const value = (name) => {
    const index = argv.indexOf(name);
    const result = index === -1 ? null : (argv[index + 1] ?? null);

    return result && !result.startsWith("--") ? result : null;
  };

  const resolved = (name, fallback = null) => {
    const result = value(name) ?? fallback;

    return result ? path.resolve(result) : null;
  };

  return {
    evidence: resolved("--evidence"),
    subjectsDir: resolved("--subjects-dir", process.env.RELEASE_SUBJECTS_DIR),
    githubOutput: resolved("--github-output", process.env.GITHUB_OUTPUT),
    reportFile: resolved("--report-file", process.env.RELEASE_SUBJECT_REPORT),
  };
};

const packageVersion = function packageVersion() {
  const packageJson = JSON.parse(
    fs.readFileSync(path.join(repositoryRoot, "package.json"), "utf-8"),
  );

  const version = process.env.VERSION ?? packageJson.version;

  const validateVersion = new Ajv2020().compile({ type: "string", minLength: 1 });

  if (!validateVersion(version)) {
    throw new Error("release version is missing from VERSION or package.json");
  }

  return version;
};

const gitValue = function gitValue(args) {
  try {
    return execFileSync("git", args, {
      cwd: repositoryRoot,
      encoding: "utf-8",
      maxBuffer: 8 * 1024 * 1024,
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return null;
  }
};

const sourceIdentity = function sourceIdentity(root) {
  const status = gitValue(["status", "--porcelain", "--untracked-files=all"]);

  const knownState = status ? "dirty" : "clean";

  return {
    commit: gitValue(["rev-parse", "HEAD"]) ?? "manual-review-required",
    tag:
      process.env.RELEASE_TAG ??
      gitValue(["describe", "--tags", "--exact-match", "HEAD"]) ??
      "manual-review-required",
    state: status === null ? "unknown" : knownState,
    sourceTreeSha256: sourceTreeSha256(root),
  };
};

const writeEvidence = function writeEvidence(filePath, evidence) {
  if (evidence.sourceTreeHashRecipe !== SOURCE_TREE_HASH_RECIPE) {
    throw new Error("sourceTreeHashRecipe must match SOURCE_TREE_HASH_RECIPE");
  }

  assertEvidenceHashes(evidence);
  fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o755 });
  const temporary = `${filePath}.tmp-${process.pid}`;
  fs.writeFileSync(temporary, `${JSON.stringify(evidence, null, 2)}\n`, { mode: 0o644 });
  fs.chmodSync(temporary, 0o644);
  fs.renameSync(temporary, filePath);
};

const releaseSubjectReport = function releaseSubjectReport(firstBuild, checksums, differences) {
  const identity = pluginIdentity(firstBuild.root);
  const source = sourceIdentity(repositoryRoot);

  const skillsOnlyProfile = identity.openaiProfiles.find(
    (profile) => profile.profile === "existing-skills-only",
  );

  const openaiProfile = identity.openaiProfiles.find((profile) => profile.profile === "new-remote");

  return createReleaseSubject({
    status: differences.length === 0 ? "pass" : "blocked",
    sourceRevision: source,
    releaseVersion: packageVersion(),
    pluginVersion: identity.version,
    archiveProfile: identity.archiveProfile,
    openaiProfile,
    skillsOnlyProfile,
    openai: {
      sha256: checksums["openai-tools.zip"],
      bytes: firstBuild.archives["openai-tools.zip"].bytes,
    },
    skillsOnly: {
      sha256: checksums["openai-skills-only.zip"],
      bytes: firstBuild.archives["openai-skills-only.zip"].bytes,
    },
    portable: {
      sha256: checksums["portable.zip"],
      bytes: firstBuild.archives["portable.zip"].bytes,
    },
    differences,
  });
};

const repositoryRoot = process.cwd();

try {
  const {
    evidence: evidencePath,
    subjectsDir,
    githubOutput,
    reportFile,
  } = parseArgs(process.argv.slice(2));

  const firstRoot = fs.mkdtempSync(path.join(os.tmpdir(), "stark-ai-repro-a-"));
  const secondRoot = fs.mkdtempSync(path.join(os.tmpdir(), "stark-ai-repro-b-"));

  try {
    const firstBuild = buildIsolated(firstRoot, repositoryRoot);
    const secondBuild = buildIsolated(secondRoot, repositoryRoot);

    const { checksums, differences } = compareArchiveBuilds(
      firstBuild.archives,
      secondBuild.archives,
    );

    if (evidencePath) {
      writeEvidence(
        evidencePath,
        buildEvidence(firstBuild, checksums, differences, sourceIdentity(repositoryRoot)),
      );
      console.log(`Wrote release evidence: ${path.relative(repositoryRoot, evidencePath)}`);
    }

    const subjectReport = releaseSubjectReport(firstBuild, checksums, differences);

    if (subjectsDir) {
      writeReleaseSubjects(subjectsDir, firstBuild);
      writeReleaseSubjectMetadata(subjectsDir, subjectReport, repositoryRoot);
    }

    writeSubjectOutputs(githubOutput, subjectReport, subjectReport.openaiProfile.archive);
    writeSubjectReport(reportFile, subjectReport);

    if (differences.length > 0) {
      writeStderr([
        "Release reproducibility failed:",
        ...differences.map((difference) => `- ${difference}`),
      ]);
      process.exitCode = 1;
    } else {
      console.log(
        [
          "Release reproducibility passed for two isolated builds.",
          ...Object.entries(checksums).map(([name, checksum]) => `${name}: ${checksum}`),
        ].join("\n"),
      );
    }
  } finally {
    fs.rmSync(firstRoot, { recursive: true, force: true });
    fs.rmSync(secondRoot, { recursive: true, force: true });
  }
} catch (error) {
  writeStderr([`Release reproducibility failed: ${error.message}`]);
  process.exitCode = 1;
}
