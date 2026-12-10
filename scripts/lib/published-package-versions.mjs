import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { unzipSync } from "fflate";
import { compareReleaseVersions } from "./release-version-policy.mjs";
import { readZipEntryModes } from "./zip-entry-modes.mjs";

export const digest = (bytes, algorithm = "sha256", encoding = "hex") =>
  createHash(algorithm).update(bytes).digest(encoding);

export const zipPayload = (bytes) => {
  const modes = readZipEntryModes(Buffer.from(bytes));

  const members = Object.entries(unzipSync(bytes))
    .filter(([name]) => !/^source-manifest\.json$/iu.test(name))
    .map(([name, data]) => [name, modes.get(name), digest(data)])
    .toSorted(([left], [right]) => left.localeCompare(right, "en"));

  return digest(JSON.stringify(members));
};

const gh = (args) => execFileSync("gh", ["api", ...args], { maxBuffer: 128 * 1024 * 1024 });

export const stableReleases = (repository, prefix = "v") =>
  JSON.parse(gh(["--paginate", "--slurp", `repos/${repository}/releases?per_page=100`]))
    .flat()
    .filter(
      ({ tag_name: tag, draft, prerelease }) =>
        !draft &&
        !prerelease &&
        tag.startsWith(prefix) &&
        /^\d+\.\d+\.\d+$/u.test(tag.slice(prefix.length)),
    )
    .toSorted((left, right) =>
      compareReleaseVersions(
        right.tag_name.slice(prefix.length),
        left.tag_name.slice(prefix.length),
      ),
    );

export const readReleaseAsset = (repository, release, name) => {
  const assets = release.assets.filter((asset) => asset.name === name);

  if (assets.length !== 1) {
    throw new Error(`${release.tag_name} must contain exactly one ${name}`);
  }

  const [asset] = assets;

  const bytes = gh([
    "-H",
    "Accept: application/octet-stream",
    `repos/${repository}/releases/assets/${asset.id}`,
  ]);

  if (asset.digest !== `sha256:${digest(bytes)}` || asset.size !== bytes.length) {
    throw new Error(`${release.tag_name}: ${name} differs from its published digest or size`);
  }

  return bytes;
};
