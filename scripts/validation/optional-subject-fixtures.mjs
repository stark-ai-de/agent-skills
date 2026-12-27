import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { releaseAssetNamesForTag } from "../lib/release-assets.mjs";
import { sha256File } from "../lib/release-subject-files.mjs";
import { encodeZipStoreV1 } from "../lib/reproducible-archive.mjs";
import { changedSubject } from "../release/optional-plugin-subjects.mjs";
import "./focus-handoff-fixtures.mjs";
import "./ads-release-admission-cases.mjs";
import { assertAttestedOptionalMembership } from "./release-membership-fixtures.mjs";

const archive = (directory, name, bytes) => {
  const file = path.join(directory, name);

  fs.writeFileSync(file, bytes);

  return { sha256: sha256File(file), bytes: bytes.length };
};

const writeFixture = (directory, product) => {
  const name = `${product}-plugin.zip`;
  const pluginId = `stark-ai-${product}`;
  const version = "1.0.0";

  const endpoint =
    product === "focus"
      ? "https://focus-mcp.stark-ai.de/mcp"
      : "https://ads-mcp.stark-ai.de/mcp";

  const bytes = encodeZipStoreV1([
    {
      path: ".codex-plugin/plugin.json",
      data: Buffer.from(JSON.stringify({ name: pluginId, version })),
    },
    {
      path: ".mcp.json",
      data: Buffer.from(JSON.stringify({ mcpServers: { [product]: { url: endpoint } } })),
    },
  ]);

  const subject = { name, ...archive(directory, name, bytes) };
  const record = { pluginId, version, endpoint, contentSha256: subject.sha256 };
  fs.writeFileSync(path.join(directory, `${product}.json`), JSON.stringify({ record, subject }));
  assert.equal(changedSubject(undefined, record), true);
  assert.equal(changedSubject(record, record), false);
  assert.throws(
    () => changedSubject(record, { ...record, contentSha256: "b".repeat(64) }),
    /new plugin or package version/u,
  );
  assert.throws(
    () => changedSubject(record, { ...record, version: "0.9.9", contentSha256: "b".repeat(64) }),
    /higher than 1.0.0/u,
  );
  assert.equal(
    changedSubject(record, { ...record, version: "1.0.1", contentSha256: "b".repeat(64) }),
    true,
  );
};

const assertLegacyDowngradeRejected = (doc, errors) => {
  const downgraded = structuredClone(doc);
  downgraded.schemaVersion = 1;
  delete downgraded.subjects.openaiSkillsOnly;
  delete downgraded.openaiSkillsOnlyProfile;
  downgraded.subjects.openai.name = "openai.zip";
  assert.ok(
    errors(downgraded).length,
    "a dual-profile release cannot use the legacy subject schema",
  );
};

export const assertOptionalSubjects = ({ directory, doc, errors, root }) => {
  assertLegacyDowngradeRejected(doc, errors);

  const choices = ["focus", "ads"];
  const subjectFile = path.join(directory, "release-subject.json");

  for (const product of choices) {
    writeFixture(directory, product);
  }

  for (const candidates of [[], ["focus"], ["ads"], choices]) {
    fs.writeFileSync(subjectFile, JSON.stringify(doc));
    execFileSync(
      "bun",
      [
        "--bun",
        path.join(root, "scripts/release/optional-plugin-subjects.mjs"),
        "merge",
        "--directory",
        directory,
        "--candidates",
        JSON.stringify(candidates),
      ],
      { cwd: root },
    );
    const selected = JSON.parse(fs.readFileSync(subjectFile));
    assert.deepEqual(errors(selected), []);
    assert.deepEqual(Object.keys(selected.optionalPlugins ?? {}), candidates.toSorted());
    assert.deepEqual(releaseAssetNamesForTag("v0.32.0", selected), [
      "openai-skills-only.zip",
      "openai-tools.zip",
      "portable.zip",
      ...candidates.toSorted().map((product) => `${product}-plugin.zip`),
      "release-subject.json",
    ]);
  }

  const swapped = JSON.parse(fs.readFileSync(subjectFile));
  assertAttestedOptionalMembership({ root, doc: swapped, base: doc });
  Object.assign(
    swapped.subjects.focus,
    archive(directory, "focus-plugin.zip", fs.readFileSync(path.join(directory, "ads-plugin.zip"))),
  );
  assert.ok(errors(swapped).some((error) => error.includes("plugin identity")));
  fs.unlinkSync(path.join(directory, "focus-plugin.zip"));
  assert.ok(errors(swapped).some((error) => error.includes("archive is missing")));
  console.log("Shared release subject and legacy asset fixtures passed.");
};
