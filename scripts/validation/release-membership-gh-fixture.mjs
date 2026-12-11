#!/usr/bin/env node
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const fixture = JSON.parse(fs.readFileSync(process.env.RELEASE_MEMBERSHIP_FIXTURE, "utf-8"));
const args = process.argv.slice(2);

fs.appendFileSync(fixture.calls, `${JSON.stringify(args)}\n`);

const value = (name) => args[args.indexOf(name) + 1];
const digest = (bytes) => `sha256:${crypto.createHash("sha256").update(bytes).digest("hex")}`;

const verify = () => {
  assert.equal(fixture.proofAvailable, true, "No approved metadata attestation");
  assert.equal(fs.readFileSync(args[2], "utf-8"), fixture.approved, "Unattested metadata bytes");
  assert.equal(value("--repo"), fixture.repository);
  assert.equal(value("--signer-workflow"), fixture.signerWorkflow);
  assert.equal(value("--signer-digest"), fixture.sourceRevision);
  assert.equal(value("--source-digest"), fixture.sourceRevision);
  assert.equal(value("--source-ref"), "refs/heads/main");
  assert.equal(value("--format"), "json");
  console.log("[]");
};

const release = () => {
  const document = JSON.parse(fixture.approved);

  const assets = Object.values(document.subjects).map((subject, index) => ({
    id: index + 10,
    name: subject.name,
    digest: `sha256:${subject.sha256}`,
  }));

  return {
    tag_name: fixture.tag,
    draft: false,
    prerelease: false,
    published_at: "2026-12-09T12:00:00Z",
    assets: [
      ...assets,
      { id: 1, name: "release-subject.json", digest: digest(fixture.downloaded) },
    ].filter(({ name }) => !(fixture.removedAssets ?? []).includes(name)),
  };
};

const sourceCapability = () => {
  if (fixture.capabilityStatus || fixture.optionalPipeline === false) {
    console.error(`gh: source capability request failed (HTTP ${fixture.capabilityStatus ?? 404})`);
    process.exitCode = 1;

    return;
  }

  console.log(
    JSON.stringify({
      type: fixture.capabilityType ?? "file",
      path: "scripts/release/optional-plugin-subjects.mjs",
      sha: "e".repeat(40),
    }),
  );
};

const api = () => {
  const endpoint = args.at(-1);
  const prefix = `repos/${fixture.repository}`;

  if (endpoint === `${prefix}/releases?per_page=100`) {
    console.log(JSON.stringify([[release()]]));
  } else if (endpoint === `${prefix}/releases/assets/1`) {
    process.stdout.write(fixture.downloaded);
  } else if (endpoint === `${prefix}/git/ref/tags/${fixture.tag}`) {
    const type = fixture.tagType ?? "tag";
    const sha = type === "tag" ? "d".repeat(40) : fixture.tagRevision;
    console.log(JSON.stringify({ object: { type, sha } }));
  } else if (endpoint === `${prefix}/git/tags/${"d".repeat(40)}`) {
    console.log(JSON.stringify({ object: { type: "commit", sha: fixture.tagRevision } }));
  } else if (
    endpoint ===
    `${prefix}/contents/scripts/release/optional-plugin-subjects.mjs?ref=${fixture.tagRevision}`
  ) {
    sourceCapability();
  } else {
    throw new Error(`Unexpected fixture API request: ${endpoint}`);
  }
};

if (args[0] === "attestation" && args[1] === "verify") {
  verify();
} else if (args[0] === "release" && args[1] === "download") {
  assert.equal(args[2], fixture.tag);
  assert.equal(value("--repo"), fixture.repository);
  assert.equal(value("--pattern"), "release-subject.json");
  fs.writeFileSync(path.join(value("--dir"), "release-subject.json"), fixture.downloaded);
} else if (args[0] === "api") {
  api();
} else {
  throw new Error(`Unexpected fixture command: ${args.join(" ")}`);
}
