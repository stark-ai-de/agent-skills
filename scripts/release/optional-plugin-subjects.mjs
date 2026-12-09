import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import compare from "semver/functions/compare.js";

import { encodeZipStoreV1 } from "../lib/reproducible-archive.mjs";
import { previousSubjects } from "./previous-plugin-subjects.mjs";

const products = {
  focus: {
    endpoint: "https://focus-mcp.stark-ai.de/mcp",
    entries: async (endpoint) => {
      const { buildFocusEntries } = await import("../plugin/package-focus-plugin.mjs");

      return buildFocusEntries({ channel: "public", target: "openai", endpoint });
    },
  },
  ads: {
    endpoint: "https://stark-ai-ads-mcp.vercel.app/mcp",
    entries: async (serverUrl) => {
      const { buildAdsPluginEntries } = await import("../plugin/package-ads-plugin.mjs");

      return buildAdsPluginEntries({ serverUrl }).entries;
    },
  },
};

const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");

const sources = Object.fromEntries(
  Object.keys(products).map((key) => [
    key,
    JSON.parse(readFileSync(`plugins/stark-ai-${key}.source.json`)),
  ]),
);

const eligibleProducts = () =>
  Object.keys(products).filter(
    (key) =>
      Boolean(sources[key].review.demo_recording_url) &&
      (key !== "focus" ||
        sources[key].skills.every((name) => existsSync(`skills/productivity/${name}/SKILL.md`))),
  );

export const changedSubject = (baseline, candidate) => {
  if (baseline?.contentSha256 === candidate.contentSha256) {
    return false;
  }

  if (baseline && compare(candidate.version, baseline.version) <= 0) {
    throw new Error(
      `${candidate.pluginId} package changed without a new plugin version higher than ${baseline.version}`,
    );
  }

  return true;
};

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

  const descriptor = sources[key];

  const inputs = [
    "LICENSE",
    "pnpm-lock.yaml",
    "scripts/lib",
    `scripts/plugin/package-${key}-plugin.mjs`,
    `plugins/stark-ai-${key}.source.json`,
    `plugins/stark-ai-${key}.source.schema.json`,
    ...(key === "focus"
      ? [
          "scripts/focus-profiles/generate.mjs",
          "scripts/plugin/focus-package-content.mjs",
          "plugins/assets/stark-ai-focus",
          ...descriptor.skills.map((name) => `skills/productivity/${name}`),
        ]
      : [descriptor.skill.source, ...Object.values(descriptor.assets)]),
  ];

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
  const baselines = eligibleKeys.length ? previousSubjects(repository) : {};
  const candidates = eligibleKeys.filter((key) => hasChangedInputs(key, baselines[key]));

  console.log(JSON.stringify({ candidates, baselines }));
};

const build = async ({ product, baselines, directory }) => {
  if (!eligibleProducts().includes(product)) {
    throw new Error("Plugin is not eligible");
  }

  const { endpoint, entries: load } = products[product];
  const entries = await load(endpoint);
  const bytes = encodeZipStoreV1(entries);
  const descriptor = sources[product];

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

  const name = `${product}-plugin.zip`;
  writeFileSync(path.join(directory, name), bytes);

  writeFileSync(
    receipt,
    JSON.stringify({
      record,
      subject: { name, bytes: bytes.length, sha256: sha(bytes) },
    }),
  );
};

const merge = ({ candidates, directory }) => {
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

  const commands = { plan, build, merge };

  if (!Object.hasOwn(commands, operation)) {
    throw new Error("Expected plan, build or merge");
  }

  await commands[operation](values);
}
