import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { pluginArtifactPaths } from "../lib/release-plugin-artifacts.mjs";
import { repositoryRoot } from "./post-release-case-process.mjs";

const validator = path.join(repositoryRoot, "scripts/release/validate-post-release-receipt.mjs");
const renderer = path.join(repositoryRoot, "scripts/release/render-post-release-receipt.mjs");
const artifactPaths = pluginArtifactPaths(repositoryRoot);
const schema = path.join(repositoryRoot, artifactPaths.postReleaseReceiptSchema);
const manualTemplatePath = path.join(repositoryRoot, artifactPaths.manualClientLifecycleTemplate);

export const lifecycleOperation = (status, reason) => ({ status, reason });
export const manualReceiptFixture = () => JSON.parse(fs.readFileSync(manualTemplatePath, "utf-8"));

export const validateFixture = function validateFixture(receipt) {
  const fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), "post-release-receipt-"));
  const fixturePath = path.join(fixtureRoot, "receipt.json");
  fs.writeFileSync(fixturePath, `${JSON.stringify(receipt, null, 2)}\n`);

  try {
    return {
      ok: true,
      output: execFileSync(
        process.execPath,
        [validator, "--schema", schema, "--file", fixturePath],
        {
          cwd: repositoryRoot,
          encoding: "utf-8",
          stdio: ["ignore", "pipe", "pipe"],
        },
      ),
    };
  } catch (error) {
    return { ok: false, stderr: error.stderr?.toString() ?? "" };
  } finally {
    fs.rmSync(fixtureRoot, { recursive: true, force: true });
  }
};

export const renderFixture = function renderFixture(kind, environment) {
  const fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), "post-release-render-"));
  const fixturePath = path.join(fixtureRoot, "receipt.json");

  try {
    execFileSync(process.execPath, [renderer, "--render", kind, "--file", fixturePath], {
      cwd: repositoryRoot,
      env: { ...process.env, ...environment },
      stdio: ["ignore", "pipe", "pipe"],
    });
    const receipt = JSON.parse(fs.readFileSync(fixturePath, "utf-8"));
    assert.equal(validateFixture(receipt).ok, true, `${kind} renderer produced an invalid receipt`);

    return receipt;
  } finally {
    fs.rmSync(fixtureRoot, { recursive: true, force: true });
  }
};
