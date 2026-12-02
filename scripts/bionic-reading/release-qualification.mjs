import assert from "node:assert/strict";
import valid from "semver/functions/valid.js";
import { git, readAt } from "./release-plan.mjs";

const cellFields = ["agent", "version", "strategy", "qualifiedCapability", "os", "profileMode"];

const cellKey = (row) => {
  const values = cellFields.map((key) => row[key]);

  for (const value of values) {
    assert.match(value, /\S/u, "Native qualification requires an exact bounded capability");
  }

  assert.equal(valid(row.version), row.version, "Host version must be exact");

  return JSON.stringify(values);
};

const advertisedCells = (matrix) => {
  assert.equal(matrix.schemaVersion, 1, "Unknown compatibility matrix schema");
  const cells = new Set();

  for (const claim of matrix.capabilities.filter((row) => row.evidence === "native-qualified")) {
    const bounds = matrix.nativeQualified.filter(
      (row) => row.agent === claim.agent && row.version === claim.version,
    );

    assert.ok(bounds.length, "Advertised native capability lacks profile and OS bounds");

    for (const { os, profileMode } of bounds) {
      cells.add(cellKey({ ...claim, os, profileMode }));
    }
  }

  assert.ok(cells.size, "No native-qualified capabilities in packed compatibility matrix");

  return cells;
};

const checkReport = ({ root, evidenceCommit, commit, sha256 }, report) => {
  assert.match(
    report ?? "",
    /^skill-evals\/bionic-reading\/runs\/[\w.-]+\.md$/u,
    "Expected an immutable component report",
  );
  const source = readAt(root, evidenceCommit, report);
  assert.ok(
    source.includes(commit) && source.includes(sha256),
    "Report must identify the tested commit and tarball SHA-256",
  );
};

const checkObservation = (row) => {
  assert.equal(row.result, "passed", "Native observation did not pass");
  assert.match(row.date ?? "", /^\d{4}-\d{2}-\d{2}$/u, "Native observation date required");
  assert.equal(new Date(row.date).toISOString().slice(0, 10), row.date, "Invalid observation date");
  assert.ok(
    Array.isArray(row.testCommands) && row.testCommands.length,
    "Native observation commands required",
  );

  for (const command of row.testCommands) {
    assert.match(command, /\S/u, "Native observation command required");
  }
};

export const verifyQualification = (context, identity, matrix) => {
  const { root, evidenceCommit } = context;
  assert.match(evidenceCommit ?? "", /^[a-f0-9]{40}$/u, "Supply the full qualification commit");
  assert.equal(
    git(root, "cat-file", "-t", evidenceCommit).trim(),
    "commit",
    "Expected a qualification commit",
  );
  const evidencePath = `skill-evals/bionic-reading/releases/${identity.version}.json`;
  const record = JSON.parse(readAt(root, evidenceCommit, evidencePath));

  for (const [key, expected] of Object.entries(identity)) {
    assert.equal(record[key], expected, `Qualification ${key} differs from release`);
  }

  const remaining = advertisedCells(matrix);

  for (const row of record.observations) {
    assert.ok(remaining.delete(cellKey(row)), "Unexpected or duplicate native qualification cell");
    checkObservation(row);
    checkReport(context, row.report);
  }

  assert.equal(remaining.size, 0, "Missing native observations for advertised capabilities");
  assert.ok(
    ["met-budget", "reviewed-lower-cutoff"].includes(record.benchmark?.result),
    "Release benchmark decision required",
  );
  checkReport(context, record.benchmark.report);

  return {
    evidenceCommit,
    evidencePath,
    observations: record.observations,
    benchmark: record.benchmark,
  };
};
