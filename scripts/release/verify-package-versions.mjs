import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { checkReleaseVersion, compareReleaseVersions } from "../lib/release-version-policy.mjs";
import {
  digest,
  readReleaseAsset,
  stableReleases,
  zipPayload,
} from "../lib/published-package-versions.mjs";

const catalogPackages = (subject) =>
  [
    ["openai", subject.openaiProfile?.version ?? subject.pluginVersion],
    ["openaiSkillsOnly", subject.openaiSkillsOnlyProfile?.version],
    ["portable", subject.pluginVersion],
  ].filter(([key]) => subject.subjects[key]);

const verifyCatalog = (repository, tag, directory) => {
  const current = JSON.parse(fs.readFileSync(path.join(directory, "release-subject.json")));
  const previous = stableReleases(repository).find((release) => release.tag_name !== tag);

  if (!previous) {
    return;
  }

  const baseline = JSON.parse(readReleaseAsset(repository, previous, "release-subject.json"));

  if (baseline.status !== "pass" || baseline.releaseVersion !== previous.tag_name.slice(1)) {
    throw new Error("Published catalog release subject identity mismatch");
  }

  const versions = Object.fromEntries(catalogPackages(baseline));

  for (const [key, version] of catalogPackages(current)) {
    const { name } = current.subjects[key];
    const previousVersion = versions[key];
    const order = compareReleaseVersions(version, previousVersion);

    if (order === 0) {
      const published = readReleaseAsset(repository, previous, baseline.subjects[key].name);
      const candidate = fs.readFileSync(path.join(directory, name));

      checkReleaseVersion(
        { name, version, payload: zipPayload(candidate) },
        { version: previousVersion, payload: zipPayload(published) },
      );
    } else {
      checkReleaseVersion({ name, version }, previousVersion && { version: previousVersion });
    }
  }
};

const verifyComponent = ({ repository, tag, prefix, artifact, name }) => {
  const previous = stableReleases(repository, prefix).find((release) =>
    release.assets.some((asset) => asset.name === name),
  );

  const version = tag.slice(prefix.length);
  const bytes = fs.readFileSync(artifact);
  const payload = (data) => (name.endsWith(".zip") ? zipPayload(data) : digest(data));

  const baseline = previous && {
    version: previous.tag_name.slice(prefix.length),
    payload: payload(readReleaseAsset(repository, previous, name)),
  };

  checkReleaseVersion({ name, version, payload: payload(bytes) }, baseline);
};

const verifyNpm = async ({ name, version, artifact }) => {
  const endpoint = `https://registry.npmjs.org/${encodeURIComponent(name)}`;
  const response = await fetch(endpoint, { signal: AbortSignal.timeout(15_000) });

  if (response.status === 404) {
    return true;
  }

  if (!response.ok) {
    throw new Error(`Could not read npm release history: HTTP ${response.status}`);
  }

  const { versions } = await response.json();
  const stable = Object.keys(versions).filter((entry) => /^\d+\.\d+\.\d+$/u.test(entry));
  const [previous] = stable.toSorted((left, right) => compareReleaseVersions(right, left));

  if (!previous) {
    return true;
  }

  return checkReleaseVersion(
    { name, version, payload: `sha512-${digest(fs.readFileSync(artifact), "sha512", "base64")}` },
    { version: previous, payload: versions[previous].dist.integrity },
  );
};

const {
  values,
  positionals: [operation],
} = parseArgs({
  allowPositionals: true,
  options: Object.fromEntries(
    ["repository", "tag", "directory", "prefix", "artifact", "name", "version"].map((key) => [
      key,
      { type: "string" },
    ]),
  ),
});

if (operation === "catalog") {
  verifyCatalog(values.repository, values.tag, values.directory);
} else if (operation === "component") {
  verifyComponent(values);
} else if (operation === "npm") {
  console.log((await verifyNpm(values)) ? "publish" : "already-published");
} else {
  throw new Error("Expected catalog, component or npm version verification");
}
