import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { optionalProducts } from "../lib/optional-release-products.mjs";
import { publishedReleaseSource } from "../lib/published-release-source.mjs";
import { verifyReleaseSubjectAttestation } from "../lib/release-subject-attestation.mjs";

const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");

const gh = (args) => execFileSync("gh", args, { maxBuffer: 8 * 1024 * 1024 });

const verifyPreviousSubject = (repository, release, sourceRevision, body) => {
  const directory = mkdtempSync(path.join(os.tmpdir(), "previous-plugin-subject-"));

  try {
    const file = path.join(directory, "release-subject.json");
    writeFileSync(file, body, { mode: 0o600 });

    return verifyReleaseSubjectAttestation({
      file,
      repository,
      sourceRevision,
      tag: release.tag_name,
    });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
};

const readPreviousSubject = (repository, release, sourceRevision) => {
  const metadata = release.assets.find(({ name }) => name === "release-subject.json");

  if (!metadata) {
    throw new Error("Published plugin release lacks release-subject.json");
  }

  const body = gh([
    "api",
    "-H",
    "Accept: application/octet-stream",
    `repos/${repository}/releases/assets/${metadata.id}`,
  ]);

  if (metadata.digest !== `sha256:${sha(body)}`) {
    throw new Error("Published release subject digest mismatch");
  }

  return verifyPreviousSubject(repository, release, sourceRevision, body);
};

const previousPlugin = (release, document, key) => {
  const asset = release.assets.find(({ name }) => name === optionalProducts[key].archive);
  const record = document.optionalPlugins?.[key];

  if (!asset && !record) {
    return null;
  }

  if (!asset) {
    throw new Error(`Attested plugin archive is missing: ${key}-plugin.zip`);
  }

  if (!record || asset.digest !== `sha256:${document.subjects[key]?.sha256}`) {
    throw new Error("Published plugin digest mismatch");
  }

  return { ...record, revision: document.sourceRevision.commit };
};

export const previousSubjects = (repository, products = Object.keys(optionalProducts)) => {
  const pages = JSON.parse(
    gh(["api", "--paginate", "--slurp", `repos/${repository}/releases?per_page=100`]),
  );

  const result = {};

  const { version } = JSON.parse(readFileSync("package.json"));

  const releases = pages
    .flat()
    .filter(
      (item) =>
        !item.draft &&
        !item.prerelease &&
        /^v\d+\.\d+\.\d+$/u.test(item.tag_name) &&
        item.tag_name !== `v${version}`,
    );

  for (const release of releases.toSorted((a, b) => b.published_at.localeCompare(a.published_at))) {
    if (products.every((key) => result[key])) {
      break;
    }

    const source = publishedReleaseSource(repository, release.tag_name);

    if (!source.optional) {
      continue;
    }

    const document = readPreviousSubject(repository, release, source.revision);

    for (const key of products) {
      const previous = previousPlugin(release, document, key);
      result[key] ??= previous;
    }
  }

  return result;
};
