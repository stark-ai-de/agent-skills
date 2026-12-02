import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";
import { load as parseYaml } from "js-yaml";
import qualificationSchema from "../../plugins/stark-ai-focus.qualification.schema.json" with { type: "json" };
import schema from "../../plugins/stark-ai-focus.source.schema.json" with { type: "json" };
import { listTrackedSourceFiles } from "../lib/git-index.mjs";
import { validateOpenAiYaml } from "../lib/openai-contract.mjs";
import {
  assertSafeArchivePath,
  encodeZipStoreV1,
  writeZipStoreV1,
} from "../lib/reproducible-archive.mjs";
import { generateProfileEntries } from "../focus-profiles/generate.mjs";

const checkDescriptor = new Ajv2020({ strict: true }).compile(schema);

const checkQualification = new Ajv2020({
  strict: true,
  formats: {
    date: {
      validate: (value) =>
        /^\d{4}-\d{2}-\d{2}$/u.test(value) && Number.isFinite(Date.parse(`${value}T00:00:00Z`)),
    },
    "date-time": { validate: (value) => Number.isFinite(Date.parse(value)) },
  },
}).compile(qualificationSchema);

const json = (value) => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
const digest = (data) => crypto.createHash("sha256").update(data).digest("hex");
const schemaRoot = "https://agent-plugins.org/schemas/1.0.0";
const assets = ["logo.png", "logo-dark.png", "composer-icon.png", "composer-icon-dark.png"];

export const qualifiedUrl = (value) => {
  const url = new URL(value);
  const hostname = url.hostname.replaceAll(/^\[|\]$/gu, "");

  const reserved =
    /(?:^|\.)(?:localhost|local|internal|invalid|test|example)\.?$/iu.test(hostname) ||
    /(?:^|\.)example\.(?:com|org|net)\.?$/iu.test(hostname);

  const credentialsOrSuffix = [url.username, url.password, url.search, url.hash].some(Boolean);

  const invalidHost = [
    !hostname.includes("."),
    net.isIP(hostname) !== 0,
    reserved,
    hostname.endsWith("."),
  ].some(Boolean);

  if ([url.protocol !== "https:", credentialsOrSuffix, invalidHost].some(Boolean)) {
    throw new Error("Focus requires a qualified public HTTPS endpoint");
  }

  return url.href;
};

export const validateQualificationRecord = (record, source) => {
  if (!checkQualification(record) || record.pluginVersion !== source.version)
    {throw new Error("Missing Reader deployment qualification evidence");}

  const endpoint = qualifiedUrl(record.endpoint);

  if (record.endpoint !== endpoint || new URL(endpoint).pathname !== "/mcp")
    {throw new Error("Missing Reader deployment qualification evidence");}

  return { endpoint };
};

function sourceFile(root, relative) {
  assertSafeArchivePath(relative);
  const target = path.resolve(root, relative);

  if (fs.realpathSync(target) !== target || !fs.lstatSync(target).isFile())
    {throw new Error("Unexpected linked or non-file input: " + relative);}

  return fs.readFileSync(target);
}

function skillPayload(name, relative) {
  if (["SKILL.md", "agents/openai.yaml"].includes(relative)) {return true;}

  if (name === "focus-mode")
    {return /^(?:THIRD_PARTY_NOTICES\.md|licenses\/[A-Za-z0-9_.-]+\.(?:txt|md)|references\/profiles\/(?:i-have-adhd|caveman|ultracave|megacave|ponytail)\.md|references\/profiles\/manifest\.json)$/u.test(
      relative,
    );}

  return [
    "references/supported-agents.md",
    "references/workflows.md",
    "assets/fallback-prompt.md",
  ].includes(relative);
}

function canonicalSkill(root, channel, name) {
  const source = `${channel === "candidate" ? "incubator/" : ""  }skills/productivity/${  name}`;
  const errors = validateOpenAiYaml(root, { source, name });

  if (errors.length) {throw new Error(errors.join("\n"));}

  const skill = sourceFile(root, `${source  }/SKILL.md`).toString("utf-8");
  const header = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u.exec(skill);
  const metadata = header && parseYaml(header[1]);

  if (
    metadata?.name !== name ||
    (String(metadata?.metadata?.internal) === "true") !== (channel === "candidate")
  )
    {throw new Error("Incorrect skill name or admission channel: " + name);}

  const files = listTrackedSourceFiles(root, path.join(root, source), source);

  for (const file of files)
    {if (!skillPayload(name, file.relative))
      throw new Error("Unexpected skill payload: " + file.relative);}

  return files.map((file) => ({
    path: `skills/${  name  }/${  file.relative}`,
    data: sourceFile(root, file.gitPath),
  }));
}

export async function buildFocusEntries({ root = process.cwd(), channel = "candidate", endpoint }) {
  if (!["candidate", "public"].includes(channel)) {throw new Error("Unknown Focus channel");}

  const url = qualifiedUrl(endpoint);
  const descriptor = "plugins/stark-ai-focus.source.json";
  listTrackedSourceFiles(root, path.join(root, descriptor), descriptor);
  const source = JSON.parse(sourceFile(root, descriptor));

  if (!checkDescriptor(source))
    {throw new Error("Invalid Focus descriptor: " + JSON.stringify(checkDescriptor.errors));}

  const manifest = {
    $schema: `${schemaRoot  }/plugin.schema.json`,
    name: source.name,
    version: source.version,
    description: source.description,
    author: { name: source.publisher },
    homepage: source.website,
    repository: source.website,
    license: "Apache-2.0",
    extensions: {
      "com.openai": {
        onboardingSkill: "./skills/focus-mode/SKILL.md",
        interface: {
          displayName: source.displayName,
          shortDescription: "Adaptive replies and selected-text Reader",
          longDescription: source.description,
          developerName: source.publisher,
          category: "Productivity",
          capabilities: ["Read"],
          defaultPrompt: source.starters,
          websiteURL: source.website,
          supportURL: `${source.website  }/issues`,
          privacyPolicyURL: `${source.listing  }#privacy`,
          termsOfServiceURL: `${source.listing  }#terms`,
          logo: "./assets/logo.png",
          logoDark: "./assets/logo-dark.png",
          composerIcon: "./assets/composer-icon.png",
          composerIconDark: "./assets/composer-icon-dark.png",
        },
      },
    },
  };

  const mcp = {
    $schema: `${schemaRoot  }/mcp.schema.json`,
    mcpServers: {
      [source.connection.name]: {
        type: source.connection.type,
        url,
        extensions: { "com.openai": { auth: { type: source.connection.auth } } },
      },
    },
  };

  const entries = [
    { path: "plugin.json", data: json(manifest) },
    { path: "mcp.json", data: json(mcp) },
    { path: "LICENSE", data: sourceFile(root, "LICENSE") },
    {
      path: "README.md",
      data: Buffer.from(
        `# ${  source.displayName  }\n\n${  source.description  }\n\n${  source.listing  }\n`,
      ),
    },
  ];

  for (const name of source.skills) {entries.push(...canonicalSkill(root, channel, name));}

  const generated = await generateProfileEntries(root, {
    skillRoot: path.join(
      root,
      `${channel === "candidate" ? "incubator/" : ""  }skills/productivity/focus-mode`,
    ),
  });

  const canonical = entries.filter((entry) => entry.path.startsWith("skills/focus-mode/"));

  if (generated.length !== canonical.length)
    {throw new Error("Generated Focus profile inventory differs from the skill");}

  for (const entry of generated) {
    assertSafeArchivePath(entry.path);
    const packaged = canonical.find((item) => item.path === `skills/focus-mode/${  entry.path}`);

    if (!packaged || !packaged.data.equals(entry.data))
      {throw new Error("Stale generated Focus entry: " + entry.path);}
  }

  const assetRoot = "plugins/assets/stark-ai-focus";
  listTrackedSourceFiles(root, path.join(root, assetRoot), assetRoot);

  for (const name of assets)
    {entries.push({ path: "assets/" + name, data: sourceFile(root, assetRoot + "/" + name) });}

  const files = Object.fromEntries(
    entries
      .map((entry) => [entry.path, digest(entry.data)])
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );

  entries.push({
    path: "source-manifest.json",
    data: json({
      name: source.name,
      version: source.version,
      channel,
      descriptorSha256: digest(sourceFile(root, descriptor)),
      files,
    }),
  });

  return entries;
}

export async function packageFocus({
  root = process.cwd(),
  channel = "candidate",
  evidence,
  output,
  expectedDigest,
}) {
  const record = JSON.parse(fs.readFileSync(evidence, "utf-8"));
  const source = JSON.parse(sourceFile(root, "plugins/stark-ai-focus.source.json"));
  const { endpoint } = validateQualificationRecord(record, source);
  const entries = await buildFocusEntries({ root, channel, endpoint });

  if (expectedDigest && digest(encodeZipStoreV1(entries)) !== expectedDigest)
    {throw new Error("Focus release digest differs from approved ZIP");}

  return writeZipStoreV1({
    entries,
    output: output ?? path.join(root, "dist/openai", `${source.name  }-${  source.version  }.zip`),
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const { values } = parseArgs({
    options: {
      channel: { type: "string" },
      output: { type: "string" },
      evidence: { type: "string" },
    },
  });

  if (!values.evidence) {throw new Error("Supply --evidence <qualified deployment record.json>");}

  console.log(JSON.stringify(await packageFocus(values)));
}
