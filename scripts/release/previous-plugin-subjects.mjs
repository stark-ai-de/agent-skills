import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const products = ["focus", "ads"];

const gh = (args) => execFileSync("gh", args, { maxBuffer: 8 * 1024 * 1024 });

const readPreviousSubject = (repository, release) => {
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

  const document = JSON.parse(body);

  if (document.status !== "pass" || document.releaseVersion !== release.tag_name.slice(1)) {
    throw new Error("Published release subject identity mismatch");
  }

  return document;
};

const previousPlugin = (release, document, key) => {
  const asset = release.assets.find(({ name }) => name === `${key}-plugin.zip`);

  if (!asset) {
    return null;
  }

  const record = document.optionalPlugins?.[key];

  if (!record || asset.digest !== `sha256:${document.subjects[key]?.sha256}`) {
    throw new Error("Published plugin digest mismatch");
  }

  return { ...record, revision: document.sourceRevision.commit };
};

export const previousSubjects = (repository) => {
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

    if (
      !products.some(
        (key) => !result[key] && release.assets.some(({ name }) => name === `${key}-plugin.zip`),
      )
    ) {
      continue;
    }

    const document = readPreviousSubject(repository, release);

    for (const key of products) {
      result[key] ??= previousPlugin(release, document, key);
    }
  }

  return result;
};
