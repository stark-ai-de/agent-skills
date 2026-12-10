import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createReleaseSubject } from "../lib/release-subject.mjs";
import { sha256File } from "../lib/release-subject-files.mjs";
import { outputValue, repositoryRoot, run } from "./post-release-case-process.mjs";

const subjectFixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), "post-release-subjects-"));

try {
  const subjectsRoot = path.join(subjectFixtureRoot, "subjects");
  const publishedRoot = path.join(subjectFixtureRoot, "published");
  const outputPath = path.join(subjectFixtureRoot, "github-output");
  const assetNamesPath = path.join(subjectFixtureRoot, "asset-names.json");
  fs.mkdirSync(subjectsRoot, { recursive: true });
  fs.mkdirSync(publishedRoot, { recursive: true });

  for (const name of ["openai.zip", "portable.zip"]) {
    fs.writeFileSync(path.join(subjectsRoot, name), `${name}:verified\n`);
    fs.copyFileSync(path.join(subjectsRoot, name), path.join(publishedRoot, name));
  }

  const subjectPath = path.join(subjectsRoot, "release-subject.json");

  const currentSubject = createReleaseSubject({
    status: "pass",
    sourceRevision: {
      commit: "d".repeat(40),
      tag: "v0.20.1",
      state: "clean",
    },
    releaseVersion: "0.20.1",
    pluginVersion: "0.20.0",
    archiveProfile: "zip-store-v1",
    openai: {
      sha256: sha256File(path.join(subjectsRoot, "openai.zip")),
      bytes: fs.statSync(path.join(subjectsRoot, "openai.zip")).size,
    },
    portable: {
      sha256: sha256File(path.join(subjectsRoot, "portable.zip")),
      bytes: fs.statSync(path.join(subjectsRoot, "portable.zip")).size,
    },
  });

  const writeSubject = (subject) =>
    fs.writeFileSync(subjectPath, `${JSON.stringify(subject, null, 2)}\n`);

  const writeAssetNames = (names) =>
    fs.writeFileSync(assetNamesPath, `${JSON.stringify([...names].toSorted())}\n`);

  writeSubject(currentSubject);
  writeAssetNames(["openai.zip", "portable.zip"]);

  const compareArgs = [
    path.join(repositoryRoot, "scripts/release/compare-release-subjects.mjs"),
    "--tag",
    "v0.20.1",
    "--release-sha",
    "d".repeat(40),
    "--package-status",
    "pass",
    "--subjects-dir",
    subjectsRoot,
    "--published-dir",
    publishedRoot,
    "--asset-names-file",
    assetNamesPath,
    "--github-output",
    outputPath,
  ];

  run(process.execPath, compareArgs);
  assert.equal(outputValue(outputPath, "status"), "pass");
  writeAssetNames(["openai.zip", "portable.zip", "unexpected.txt"]);
  run(process.execPath, compareArgs);
  assert.equal(
    outputValue(outputPath, "status"),
    "blocked",
    "post-release proof must reject unexpected direct assets",
  );
  writeAssetNames(["openai.zip", "portable.zip"]);
  fs.writeFileSync(path.join(publishedRoot, "openai.zip"), "tampered\n");
  run(process.execPath, compareArgs);
  assert.equal(outputValue(outputPath, "status"), "blocked");
  fs.rmSync(path.join(publishedRoot, "portable.zip"));
  run(process.execPath, compareArgs);
  assert.equal(outputValue(outputPath, "status"), "blocked");

  for (const name of ["openai.zip", "portable.zip"]) {
    fs.copyFileSync(path.join(subjectsRoot, name), path.join(publishedRoot, name));
  }

  for (const mutate of [
    (subject) => {
      subject.sourceRevision.commit = "c".repeat(40);
    },
    (subject) => {
      subject.sourceRevision.tag = "v0.21.0";
    },
    (subject) => {
      subject.releaseVersion = "0.21.0";
    },
    (subject) => {
      subject.sourceRevision.state = "dirty";
    },
    (subject) => {
      subject.status = "blocked";
    },
  ]) {
    const invalid = structuredClone(currentSubject);
    mutate(invalid);
    writeSubject(invalid);
    run(process.execPath, compareArgs);
    assert.equal(outputValue(outputPath, "status"), "blocked");
  }

  const currentV021Subject = structuredClone(currentSubject);
  currentV021Subject.sourceRevision.tag = "v0.21.0";
  currentV021Subject.releaseVersion = "0.21.0";
  currentV021Subject.pluginVersion = "1.1.0";
  writeSubject(currentV021Subject);
  const hostedV021Subject = structuredClone(currentV021Subject);
  hostedV021Subject.sourceRevision.tag = "manual-review-required";
  const publishedSubjectPath = path.join(publishedRoot, "release-subject.json");
  fs.writeFileSync(publishedSubjectPath, `${JSON.stringify(hostedV021Subject, null, 2)}\n`);
  const compareV021Args = [...compareArgs];
  compareV021Args[compareV021Args.indexOf("--tag") + 1] = "v0.21.0";
  writeAssetNames(["openai.zip", "portable.zip", "release-subject.json"]);
  run(process.execPath, compareV021Args);
  assert.equal(
    outputValue(outputPath, "status"),
    "pass",
    "hosted JSON may retain its pre-tag marker when all release semantics match",
  );

  for (const mutate of [
    (subject) => {
      subject.sourceRevision.commit = "c".repeat(40);
    },
    (subject) => {
      subject.sourceRevision.state = "dirty";
    },
    (subject) => {
      subject.releaseVersion = "0.21.1";
    },
    (subject) => {
      subject.pluginVersion = "1.1.1";
    },
    (subject) => {
      subject.archiveProfile = "other-profile";
    },
    (subject) => {
      subject.subjects.openai.bytes += 1;
    },
  ]) {
    const invalidHosted = structuredClone(hostedV021Subject);
    mutate(invalidHosted);
    fs.writeFileSync(publishedSubjectPath, `${JSON.stringify(invalidHosted, null, 2)}\n`);
    run(process.execPath, compareV021Args);
    assert.equal(outputValue(outputPath, "status"), "blocked");
  }

  fs.rmSync(publishedSubjectPath);
  run(process.execPath, compareV021Args);
  assert.equal(
    outputValue(outputPath, "status"),
    "blocked",
    "v0.21.0 and newer releases require the direct metadata asset",
  );

  const unsupportedSubject = structuredClone(currentSubject);
  unsupportedSubject.sourceRevision.tag = "v0.20.0";
  unsupportedSubject.releaseVersion = "0.20.0";
  writeSubject(unsupportedSubject);
  const unsupportedCompareArgs = [...compareArgs];
  unsupportedCompareArgs[unsupportedCompareArgs.indexOf("--tag") + 1] = "v0.20.0";
  run(process.execPath, unsupportedCompareArgs);
  assert.equal(
    outputValue(outputPath, "status"),
    "blocked",
    "v0.20.0 is not a legacy release boundary",
  );

  const historicalSubject = structuredClone(currentSubject);
  historicalSubject.status = "not_applicable";
  historicalSubject.sourceRevision.commit = "35101f206b2416b2ac5a5fb7205fdd65c3f843b1";
  historicalSubject.sourceRevision.tag = "v0.19.1";
  historicalSubject.sourceRevision.state = "unknown";
  historicalSubject.releaseVersion = "0.19.1";
  writeSubject(historicalSubject);
  const historicalCompareArgs = [...compareArgs];
  historicalCompareArgs[historicalCompareArgs.indexOf("--tag") + 1] = "v0.19.1";
  historicalCompareArgs[historicalCompareArgs.indexOf("--release-sha") + 1] =
    "35101f206b2416b2ac5a5fb7205fdd65c3f843b1";
  historicalCompareArgs[historicalCompareArgs.indexOf("--package-status") + 1] = "not_applicable";

  for (const historicalState of ["dirty", "unknown"]) {
    historicalSubject.sourceRevision.state = historicalState;
    writeSubject(historicalSubject);
    run(process.execPath, historicalCompareArgs);
    assert.equal(outputValue(outputPath, "status"), "not_applicable");
  }

  historicalCompareArgs[historicalCompareArgs.indexOf("--release-sha") + 1] = "e".repeat(40);
  run(process.execPath, historicalCompareArgs);
  assert.equal(outputValue(outputPath, "status"), "blocked");

  historicalCompareArgs[historicalCompareArgs.indexOf("--release-sha") + 1] =
    "35101f206b2416b2ac5a5fb7205fdd65c3f843b1";

  for (const mutate of [
    (subject) => {
      subject.sourceRevision.commit = "e".repeat(40);
    },
    (subject) => {
      subject.sourceRevision.tag = "v0.20.0";
    },
    (subject) => {
      subject.releaseVersion = "0.20.0";
    },
    (subject) => {
      subject.status = "blocked";
    },
  ]) {
    const invalidHistorical = structuredClone(historicalSubject);
    mutate(invalidHistorical);
    writeSubject(invalidHistorical);
    run(process.execPath, historicalCompareArgs);
    assert.equal(outputValue(outputPath, "status"), "blocked");
  }
} finally {
  fs.rmSync(subjectFixtureRoot, { recursive: true, force: true });
}
