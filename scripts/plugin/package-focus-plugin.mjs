import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";
import { load as parseYaml } from "js-yaml";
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
const json = (value) => Buffer.from(JSON.stringify(value, null, 2) + "\n");
const digest = (data) => crypto.createHash("sha256").update(data).digest("hex");
const schemaRoot = "https://agent-plugins.org/schemas/1.0.0";
const assets = ["logo.png", "logo-dark.png", "composer-icon.png", "composer-icon-dark.png"];

export function qualifiedUrl(value) {
  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !url.hostname.includes(".") ||
    net.isIP(url.hostname.replace(/^\[|\]$/g, "")) ||
    /(?:^|\.)(?:localhost|local|internal|invalid|test|example)\.?$/i.test(url.hostname) ||
    /(?:^|\.)example\.(?:com|org|net)\.?$/i.test(url.hostname) ||
    url.hostname.endsWith(".")
  ) {
    throw new Error("Focus requires a qualified public HTTPS endpoint");
  }
  return url.href;
}

const versionPattern = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const protocolPattern = /^\d{4}-\d{2}-\d{2}$/;
const readerResourceUri = "ui://stark-ai-focus/reader/1.0.0.html";

export function validateQualificationRecord(record, source) {
  if (!record || typeof record !== "object" || Array.isArray(record))
    throw new Error("Missing Reader deployment qualification evidence");
  const endpoint = typeof record.endpoint === "string" ? qualifiedUrl(record.endpoint) : "";
  const endpointUrl = endpoint ? new URL(endpoint) : undefined;
  const tools = Array.isArray(record.tools) ? record.tools : [];
  if (
    typeof record.pluginVersion !== "string" ||
    record.pluginVersion !== source.version ||
    typeof record.serviceVersion !== "string" ||
    !versionPattern.test(record.serviceVersion) ||
    typeof record.formatterVersion !== "string" ||
    !versionPattern.test(record.formatterVersion) ||
    typeof record.protocolVersion !== "string" ||
    !protocolPattern.test(record.protocolVersion) ||
    !Number.isFinite(Date.parse(`${record.protocolVersion}T00:00:00Z`)) ||
    record.toolSchemaVersion !== 1 ||
    !/^sha256:[a-f0-9]{64}$/.test(record.serviceDigest) ||
    !/^sha256:[a-f0-9]{64}$/.test(record.resourceDigest) ||
    typeof record.observedAt !== "string" ||
    !Number.isFinite(Date.parse(record.observedAt)) ||
    record.resourceUri !== readerResourceUri ||
    tools.length !== 2 ||
    new Set(tools).size !== 2 ||
    !tools.includes("open_reader") ||
    !tools.includes("format_text") ||
    record.endpoint !== endpoint ||
    endpointUrl?.pathname !== "/mcp"
  )
    throw new Error("Missing Reader deployment qualification evidence");
  return { endpoint };
}

function sourceFile(root, relative) {
  assertSafeArchivePath(relative);
  const target = path.resolve(root, relative);
  if (fs.realpathSync(target) !== target || !fs.lstatSync(target).isFile())
    throw new Error("Unexpected linked or non-file input: " + relative);
  return fs.readFileSync(target);
}

function skillPayload(name, relative) {
  if (["SKILL.md", "agents/openai.yaml"].includes(relative)) return true;
  if (name === "focus-mode")
    return /^(?:THIRD_PARTY_NOTICES\.md|licenses\/[A-Za-z0-9_.-]+\.(?:txt|md)|references\/profiles\/(?:i-have-adhd|caveman|ultracave|megacave|ponytail)\.md|references\/profiles\/manifest\.json)$/.test(
      relative,
    );
  return [
    "references/supported-agents.md",
    "references/workflows.md",
    "assets/fallback-prompt.md",
  ].includes(relative);
}

function canonicalSkill(root, channel, name) {
  const source = (channel === "candidate" ? "incubator/" : "") + "skills/productivity/" + name;
  const errors = validateOpenAiYaml(root, { source, name });
  if (errors.length) throw new Error(errors.join("\n"));
  const skill = sourceFile(root, source + "/SKILL.md").toString("utf8");
  const header = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(skill);
  const metadata = header && parseYaml(header[1]);
  if (
    metadata?.name !== name ||
    (String(metadata?.metadata?.internal) === "true") !== (channel === "candidate")
  )
    throw new Error("Incorrect skill name or admission channel: " + name);
  const files = listTrackedSourceFiles(root, path.join(root, source), source);
  for (const file of files)
    if (!skillPayload(name, file.relative))
      throw new Error("Unexpected skill payload: " + file.relative);
  return files.map((file) => ({
    path: "skills/" + name + "/" + file.relative,
    data: sourceFile(root, file.gitPath),
  }));
}

export async function buildFocusEntries({ root = process.cwd(), channel = "candidate", endpoint }) {
  if (!["candidate", "public"].includes(channel)) throw new Error("Unknown Focus channel");
  const url = qualifiedUrl(endpoint);
  const descriptor = "plugins/stark-ai-focus.source.json";
  listTrackedSourceFiles(root, path.join(root, descriptor), descriptor);
  const source = JSON.parse(sourceFile(root, descriptor));
  if (!checkDescriptor(source))
    throw new Error("Invalid Focus descriptor: " + JSON.stringify(checkDescriptor.errors));
  const manifest = {
    $schema: schemaRoot + "/plugin.schema.json",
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
          supportURL: source.website + "/issues",
          privacyPolicyURL: source.listing + "#privacy",
          termsOfServiceURL: source.listing + "#terms",
          logo: "./assets/logo.png",
          logoDark: "./assets/logo-dark.png",
          composerIcon: "./assets/composer-icon.png",
          composerIconDark: "./assets/composer-icon-dark.png",
        },
      },
    },
  };
  const mcp = {
    $schema: schemaRoot + "/mcp.schema.json",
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
        "# " + source.displayName + "\n\n" + source.description + "\n\n" + source.listing + "\n",
      ),
    },
  ];
  for (const name of source.skills) entries.push(...canonicalSkill(root, channel, name));
  const generated = await generateProfileEntries(root, {
    skillRoot: path.join(
      root,
      (channel === "candidate" ? "incubator/" : "") + "skills/productivity/focus-mode",
    ),
  });
  const canonical = entries.filter((entry) => entry.path.startsWith("skills/focus-mode/"));
  if (generated.length !== canonical.length)
    throw new Error("Generated Focus profile inventory differs from the skill");
  for (const entry of generated) {
    assertSafeArchivePath(entry.path);
    const packaged = canonical.find((item) => item.path === "skills/focus-mode/" + entry.path);
    if (!packaged || !packaged.data.equals(entry.data))
      throw new Error("Stale generated Focus entry: " + entry.path);
  }
  const assetRoot = "plugins/assets/stark-ai-focus";
  listTrackedSourceFiles(root, path.join(root, assetRoot), assetRoot);
  for (const name of assets)
    entries.push({ path: "assets/" + name, data: sourceFile(root, assetRoot + "/" + name) });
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
  const record = JSON.parse(fs.readFileSync(evidence, "utf8"));
  const source = JSON.parse(sourceFile(root, "plugins/stark-ai-focus.source.json"));
  const { endpoint } = validateQualificationRecord(record, source);
  const entries = await buildFocusEntries({ root, channel, endpoint });
  if (expectedDigest && digest(encodeZipStoreV1(entries)) !== expectedDigest)
    throw new Error("Focus release digest differs from approved ZIP");
  return writeZipStoreV1({
    entries,
    output: output ?? path.join(root, "dist/openai", source.name + "-" + source.version + ".zip"),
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
  if (!values.evidence) throw new Error("Supply --evidence <qualified deployment record.json>");
  console.log(JSON.stringify(await packageFocus(values)));
}
