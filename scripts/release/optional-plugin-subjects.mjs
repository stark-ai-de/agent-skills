import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { readPluginSourceRevision } from "../lib/plugin-source-revision.mjs";
import {
  committedEntries,
  optionalInputs,
  optionalProducts as products,
} from "../lib/optional-release-products.mjs";
import { checkReleaseVersion } from "../lib/release-version-policy.mjs";
import { publishedAdsUpdateEligible } from "../lib/optional-release-admission.mjs";

import { encodeZipStoreV1 } from "../lib/reproducible-archive.mjs";
import { previousSubjects } from "./previous-plugin-subjects.mjs";

const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");

const readDescriptor = (key) => {
  const { readSource, family } = products[key];

  return readSource ? readSource() : readPluginSourceRevision(process.cwd(), "HEAD", family).source;
};

const adsDirectoryEvidence = () => {
  const file = "plugin-sources/stark-ai-ads/evidence/availability.json";
  const git = (args) => execFileSync("git", args, { encoding: "utf-8" });

  return git(["ls-tree", "HEAD", "--", file]).trim()
    ? JSON.parse(git(["show", `HEAD:${file}`]))
    : [];
};

const eligibleProducts = () =>
  Object.keys(products).filter((key) => {
    const source = readDescriptor(key);

    return (
      (Boolean(source.review.demo_recording_url) ||
        (key === "ads" && publishedAdsUpdateEligible(source, adsDirectoryEvidence()))) &&
      (products[key].admitted?.(source, existsSync) ?? true)
    );
  });

export const changedSubject = (baseline, candidate) =>
  checkReleaseVersion(
    { name: candidate.pluginId, version: candidate.version, payload: candidate.contentSha256 },
    baseline && { version: baseline.version, payload: baseline.contentSha256 },
  );

const hasChangedInputs = (key, baseline) => {
  if (!baseline) {
    return true;
  }

  const { revision } = baseline;

  if (!/^[a-f0-9]{40}$/u.test(revision)) {
    throw new Error("Invalid previous plugin revision");
  }

  execFileSync("git", ["fetch", "--no-tags", "--depth=1", "origin", revision], {
    stdio: "inherit",
  });

  const { family } = products[key];
  const previous = readPluginSourceRevision(process.cwd(), revision, family);
  const current = readPluginSourceRevision(process.cwd(), "HEAD", family);

  if (previous.descriptor !== current.descriptor) {
    return true;
  }

  const inputs = optionalInputs(current, products[key]);

  return Boolean(
    execFileSync(
      "git",
      ["diff", "--name-only", "--no-renames", revision, "HEAD", "--", ...inputs],
      {
        encoding: "utf-8",
      },
    ).trim(),
  );
};

const plan = ({ repository }) => {
  const eligibleKeys = eligibleProducts();
  const baselines = eligibleKeys.length ? previousSubjects(repository, eligibleKeys) : {};
  const candidates = eligibleKeys.filter((key) => hasChangedInputs(key, baselines[key]));

  console.log(JSON.stringify({ candidates, baselines }));
};

export const buildOptionalSubject = async ({ product, baselines, directory }) => {
  if (!eligibleProducts().includes(product)) {
    throw new Error("Plugin is not eligible");
  }

  const { archive: name, endpoint } = products[product];
  const { entries, descriptor } = await committedEntries(products[product]);
  const bytes = encodeZipStoreV1(entries);

  const payload = entries.filter(
    ({ path: entryPath }) => !/^source-manifest\.json$/iu.test(entryPath),
  );

  const record = {
    pluginId: descriptor.name,
    version: descriptor.version,
    endpoint,
    contentSha256: sha(encodeZipStoreV1(payload)),
  };

  const receipt = path.join(directory, `${product}.json`);

  if (!changedSubject(JSON.parse(baselines)[product], record)) {
    writeFileSync(receipt, "null");

    return;
  }

  writeFileSync(path.join(directory, name), bytes);

  writeFileSync(
    receipt,
    JSON.stringify({
      record,
      subject: { name, bytes: bytes.length, sha256: sha(bytes) },
    }),
  );
};

export const mergeOptionalSubjects = ({ candidates, directory }) => {
  const file = path.join(directory, "release-subject.json");
  const document = JSON.parse(readFileSync(file, "utf-8"));

  for (const key of JSON.parse(candidates).toSorted()) {
    if (!Object.hasOwn(products, key)) {
      throw new Error("Unknown product in matrix");
    }

    const metadata = path.join(directory, `${key}.json`);
    const candidate = JSON.parse(readFileSync(metadata, "utf-8"));

    if (!candidate) {
      continue;
    }

    const { record, subject } = candidate;
    document.schemaVersion = 3;
    (document.optionalPlugins ??= {})[key] = record;
    document.subjects[key] = subject;
    console.log(`${key}=true`);
  }

  writeFileSync(file, `${JSON.stringify(document, null, 2)}\n`);
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const {
    values,
    positionals: [operation],
  } = parseArgs({
    allowPositionals: true,
    options: {
      repository: { type: "string" },
      baselines: { type: "string" },
      candidates: { type: "string" },
      product: { type: "string" },
      directory: { type: "string" },
    },
  });

  const commands = { plan, build: buildOptionalSubject, merge: mergeOptionalSubjects };

  if (!Object.hasOwn(commands, operation)) {
    throw new Error("Expected plan, build or merge");
  }

  await commands[operation](values);
}
