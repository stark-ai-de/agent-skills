import { focusSkillSource } from "../lib/focus-skill-source.mjs";
import fs from "node:fs";
import path from "node:path";
import { load as parseYaml } from "js-yaml";
import { listTrackedSourceFiles } from "../lib/git-source-files.mjs";
import { validateOpenAiYaml } from "../lib/openai-contract.mjs";
import { assertSafeArchivePath } from "../lib/archive-paths.mjs";
import { skillVisibility } from "../lib/skill-metadata.mjs";
import Ajv2020 from "ajv/dist/2020.js";

const validSkillHeader = new Ajv2020().compile({
  type: "object",
  required: ["name", "description", "metadata"],
  properties: {
    name: { type: "string" },
    description: { type: "string", pattern: "\\S", maxLength: 1024 },
    metadata: {
      type: "object",
      required: ["category", "version"],
      properties: {
        category: { const: "productivity" },
        version: { type: "string", pattern: "^\\d+\\.\\d+\\.\\d+$" },
      },
    },
  },
});

const profilePayload =
  /^(?:THIRD_PARTY_NOTICES\.md|licenses\/[A-Za-z0-9_.-]+\.(?:txt|md)|references\/profiles\/(?:i-have-adhd|caveman|ultracave|megacave|ponytail)\.md|references\/profiles\/manifest\.json)$/u;

const bionicPayload = new Set([
  "SKILL.md",
  "agents/openai.yaml",
  "references/supported-agents.md",
  "references/workflows.md",
  "assets/fallback-prompt.md",
]);

export const sourceFile = (root, relative) => {
  assertSafeArchivePath(relative);
  const target = path.resolve(root, relative);

  if ([fs.realpathSync(target) !== target, !fs.lstatSync(target).isFile()].some(Boolean)) {
    throw new Error(`Unexpected linked or non-file input: ${relative}`);
  }

  return fs.readFileSync(target);
};

const allowsPayload = (name, relative) => {
  if (new Set(["SKILL.md", "agents/openai.yaml"]).has(relative)) {
    return true;
  }

  return name === "focus-mode" ? profilePayload.test(relative) : bionicPayload.has(relative);
};

const skillMetadata = (root, source) => {
  const skill = sourceFile(root, `${source}/SKILL.md`).toString("utf-8");
  const header = /^---\r?\n(?<yaml>[\s\S]*?)\r?\n---(?:\r?\n|$)/u.exec(skill);
  const metadata = header ? parseYaml(header.groups.yaml) : null;

  if (!validSkillHeader(metadata)) {
    throw new Error(
      `Invalid Focus skill metadata at ${source}/SKILL.md: ${JSON.stringify(validSkillHeader.errors)}`,
    );
  }

  return metadata;
};

export const canonicalSkill = (root, channel, name) => {
  const source = focusSkillSource(root, channel, name);
  const errors = validateOpenAiYaml(root, { source, name }, { requireProducts: false });

  if (errors.length > 0) {
    throw new Error(errors.join("\n"));
  }

  const metadata = skillMetadata(root, source);

  const expectedVisibility = source.startsWith("incubator/") ? "internal" : "public";

  if (metadata.name !== name || skillVisibility(metadata.metadata) !== expectedVisibility) {
    throw new Error(`Incorrect skill name or admission channel: ${name}`);
  }

  const files = listTrackedSourceFiles(root, path.join(root, source), source);
  const unexpected = files.find((file) => !allowsPayload(name, file.relative));

  if (unexpected) {
    throw new Error(`Unexpected skill payload: ${unexpected.relative}`);
  }

  if (name === "bionic-reading") {
    const present = new Set(files.map((file) => file.relative));
    const missing = [...bionicPayload].filter((file) => !present.has(file));

    if (missing.length > 0) {
      throw new Error(`Missing required skill payload in ${source}: ${missing.join(", ")}`);
    }
  }

  return files.map((file) => ({
    path: `skills/${name}/${file.relative}`,
    data: sourceFile(root, file.gitPath),
  }));
};

export const verifyGeneratedProfiles = (entries, generated) => {
  const canonical = new Map(
    entries
      .filter((entry) => entry.path.startsWith("skills/focus-mode/"))
      .map((entry) => [entry.path.slice("skills/focus-mode/".length), entry.data]),
  );

  if (generated.length !== canonical.size) {
    throw new Error("Generated Focus profile inventory differs from the skill");
  }

  const stale = generated.find((entry) => {
    assertSafeArchivePath(entry.path);

    return !canonical.get(entry.path)?.equals(entry.data);
  });

  if (stale) {
    throw new Error(`Stale generated Focus entry: ${stale.path}`);
  }
};

export const addAssets = (entries, root, names) => {
  const assetRoot = "plugin-sources/stark-ai-focus/assets";
  listTrackedSourceFiles(root, path.join(root, assetRoot), assetRoot);
  entries.push(
    ...names.map((name) => ({
      path: `assets/${name}`,
      data: sourceFile(root, `${assetRoot}/${name}`),
    })),
  );
};

const pluginManifest = (source, schemaRoot) => ({
  $schema: `${schemaRoot}/plugin.schema.json`,
  name: source.name,
  version: source.version,
  description: source.description,
  author: { name: source.publisher },
  homepage: source.website,
  repository: source.repository,
  license: "Apache-2.0",
  extensions: {
    "com.openai": {
      onboardingSkill: "./skills/focus-mode/SKILL.md",
      review: source.review,
      publication: source.publication,
      interface: {
        displayName: source.displayName,
        shortDescription: source.shortDescription,
        longDescription: source.description,
        developerName: source.publisher,
        category: "Productivity",
        capabilities: ["Read"],
        defaultPrompt: source.starters,
        websiteURL: source.website,
        supportURL: source.support,
        privacyPolicyURL: source.privacyPolicy,
        termsOfServiceURL: source.termsOfService,
        logo: "./assets/logo.png",
        logoDark: "./assets/logo-dark.png",
        composerIcon: "./assets/composer-icon.png",
        composerIconDark: "./assets/composer-icon-dark.png",
      },
    },
  },
});

export const metadataEntries = ({ root, source, url, json, schemaRoot, target }) => {
  const manifest = pluginManifest(source, schemaRoot);
  const { connection } = source;
  const descriptors = [];

  if (target === "openai") {
    const { $schema: _schema, extensions, ...identity } = manifest;
    const { interface: listing, ...openai } = extensions["com.openai"];

    const nativeManifest = {
      ...identity,
      skills: "./skills/",
      mcpServers: "./.mcp.json",
      interface: listing,
      extensions: { "com.openai": openai },
    };

    const server = { url, extensions: { "com.openai": { auth: { type: connection.auth } } } };

    descriptors.push(
      { path: ".codex-plugin/plugin.json", data: json(nativeManifest) },
      { path: ".mcp.json", data: json({ mcpServers: { [connection.name]: server } }) },
    );
  } else {
    const mcp = {
      $schema: `${schemaRoot}/mcp.schema.json`,
      mcpServers: { [connection.name]: { type: connection.type, url } },
    };

    descriptors.push(
      { path: "plugin.json", data: json(manifest) },
      { path: "mcp.json", data: json(mcp) },
    );
  }

  return [
    ...descriptors,
    { path: "LICENSE", data: sourceFile(root, "LICENSE") },
    {
      path: "README.md",
      data: Buffer.from(
        `# ${source.displayName}\n\n${source.description}\n\n${source.website}\n\n${source.listing}\n`,
      ),
    },
  ];
};
