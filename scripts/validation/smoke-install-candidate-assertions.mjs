import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  copyGitCandidateRepository,
  fingerprintGitCandidateRepository,
} from "./smoke-install-contract.mjs";

export const assertPublicationBytes = (root) => {
  const expected = [
    ["candidate.txt", "candidate publication bytes\n"],
    ["nested/second.txt", "second publication bytes\n"],
  ];

  for (const [file, contents] of expected) {
    assert.equal(fs.readFileSync(path.join(root, file), "utf-8"), contents);
  }
};

export const appendToSameInode = (file, contents) => {
  const before = fs.lstatSync(file, { bigint: true });
  fs.appendFileSync(file, contents);
  const after = fs.lstatSync(file, { bigint: true });
  assert.equal(after.dev, before.dev);
  assert.equal(after.ino, before.ino);
  assert.notEqual(after.size, before.size);
};

export const assertCandidateOperationFails = (
  operation,
  { root, destination },
  options,
  expected,
) => {
  const invoke =
    operation === "fingerprint"
      ? () => fingerprintGitCandidateRepository(root, options)
      : () => copyGitCandidateRepository(root, destination, options);

  assert.throws(invoke, expected);
};
