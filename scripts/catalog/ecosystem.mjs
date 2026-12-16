import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { load } from "js-yaml";
import Ajv from "ajv";

export const relations = {
  source: "Source",
  runtime: "Runtime",
  includes: "Included",
  optional: "Optional",
  build: "Build / CI",
  reference: "Reference",
  planned: "Planned",
  plannedBuild: "Planned CI",
};

export const solidRelations = ["source", "runtime", "includes"];

// A dependency on a repository does not automatically make it public.
const approvedLinks = [
  ...[
    "agent-skills",
    "ssh-manager",
    "drawio-diagrams",
    "agent-skills-preview",
    "codex-analytics",
    "mgdga",
    ".github",
  ].map((name) => `https://github.com/stark-ai-de/${name}`),
  "https://github.com/servrox/code-quality",
  "https://github.com/openai/apps-sdk-ui",
  "https://github.com/modelcontextprotocol/typescript-sdk",
  "https://www.npmjs.com/package/@servrox/code-quality",
  "https://www.npmjs.com/package/@servrox/mcp-oauth",
  "https://www.npmjs.com/package/oidc-provider",
  "https://www.postgresql.org/",
  "https://wrapper-mcp.stark-ai.de",
  "https://stark-ai-de.github.io/agent-skills/",
  "https://stark-ai-de.github.io/agent-skills/skills/",
];

const projectId = { type: "string", pattern: "^[a-z][a-z0-9-]*$" };
const safeText = { type: "string", pattern: "^[A-Za-z0-9@][A-Za-z0-9 ,.'@+()/&-]*$" };

const validate = new Ajv().compile({
  type: "array",
  minItems: 1,
  items: {
    type: "object",
    additionalProperties: false,
    required: ["id", "name", "kind", "status", "description", "uses"],
    properties: {
      id: projectId,
      name: safeText,
      description: safeText,
      url: { enum: approvedLinks },
      license: { enum: ["MIT", "Apache-2.0", "Unspecified"] },
      kind: {
        enum: [
          "Repository",
          "Package",
          "MCP service",
          "Skill",
          "Skill data",
          "Skill bundle",
          "Plugin",
          "Onboarding",
          "Distribution",
          "Website",
          "External",
        ],
      },
      status: {
        enum: [
          "Public",
          "Planned",
          "Placeholder",
          "Candidate",
          "Workspace",
          "Bundled",
          "Listing",
          "Integration",
        ],
      },
      uses: {
        type: "object",
        propertyNames: { enum: Object.keys(relations) },
        additionalProperties: { type: "array", minItems: 1, uniqueItems: true, items: projectId },
      },
    },
  },
});

export const validateGraph = function validateGraph(nodes) {
  if (!validate(nodes)) {
    throw new Error(`Invalid ecosystem entry ${JSON.stringify(validate.errors)}`);
  }

  const names = new Set(nodes.map((node) => node.id));

  if (names.size !== nodes.length) {
    throw new Error("Duplicate ecosystem ID");
  }

  for (const node of nodes) {
    for (const ref of Object.values(node.uses).flat()) {
      if (!names.has(ref) || ref === node.id) {
        throw new Error(`Bad reference from ${node.id} to ${ref}`);
      }
    }
  }
};

const descriptor = function descriptor(root, family) {
  const name = `stark-ai-${family}`;
  const registry = path.join(root, "plugin-sources/registry.json");
  let file = `plugins/${name}.source.json`;

  if (existsSync(registry)) {
    const { sources } = JSON.parse(readFileSync(registry, "utf-8"));

    if (sources[name] !== `plugin-sources/${name}/source.json`) {
      throw new Error(`Unexpected public descriptor location for ${name}`);
    }

    file = sources[name];
  }

  const source = JSON.parse(readFileSync(path.join(root, file), "utf-8"));

  if ((source.pluginId ?? source.name) !== name) {
    throw new Error(`Wrong public descriptor owner for ${name}`);
  }

  return source;
};

const listing = function listing(url) {
  if (!/^https:\/\/chatgpt\.com\/plugins\/[a-z0-9_]+$/u.test(url)) {
    throw new Error("Invalid plugin listing");
  }

  return url;
};

const sourceFacts = function sourceFacts(root) {
  const developer = descriptor(root, "developer");
  const focus = descriptor(root, "focus");
  const ads = descriptor(root, "ads");
  const { profiles } = developer.openai;
  const lock = load(readFileSync(path.join(root, "pnpm-lock.yaml"), "utf-8"));
  const [version] = lock.importers["."].devDependencies["@servrox/code-quality"].version.split("(");
  const skills = developer.skills.map((skill) => skill.name);

  if (!skills.every((name) => /^[a-z0-9-]+$/u.test(name)) || !/^\d+\.\d+\.\d+$/u.test(version)) {
    throw new Error("Unexpected skill name or quality version");
  }

  return {
    developer: { url: listing(profiles["existing-skills-only"].listingUrl) },
    tools: { url: listing(profiles["new-remote"].listingUrl) },
    "dev-skills": { members: skills },
    quality: { note: `Catalog lockfile · ${version}` },
    focus: { members: focus.skills },
    ads: { members: [ads.skill.name] },
  };
};

const checkMembership = (node, nodes) => {
  const expected = nodes
    .filter((other) => node.uses.includes.includes(other.id))
    .map((other) => other.name);

  if (
    !expected.every((name) => node.members.includes(name)) ||
    (node.id !== "dev-skills" && expected.length !== node.members.length)
  ) {
    throw new Error(`Skill membership changed for ${node.id}`);
  }
};

const resolveSkill = (root, node) => {
  const folder = ["reading", "focus-mode"].includes(node.id)
    ? "productivity"
    : "engineering-workflows";

  if (!/^[a-z0-9-]+$/u.test(node.name)) {
    throw new Error("Invalid skill slug");
  }

  const file = path.posix.join("skills", folder, node.name, "SKILL.md");

  if (existsSync(path.join(root, file))) {
    node.status = "Public";
    node.url = `https://github.com/stark-ai-de/agent-skills/blob/main/${file}`;
  } else if (node.status !== "Candidate" || !existsSync(path.join(root, "incubator", file))) {
    throw new Error(`Missing skill ${node.name}`);
  }
};

const updateStandalone = (nodes) => {
  const sources = nodes.find((node) => node.id === "standalone").uses;

  const promoted = new Set(
    nodes.filter((n) => n.kind === "Skill" && n.status === "Public").map((n) => n.id),
  );

  sources.includes.push(...sources.planned.filter((key) => promoted.has(key)));

  sources.planned = sources.planned.filter((key) => !promoted.has(key));
};

export const readEcosystem = (root) => {
  const nodes = JSON.parse(readFileSync(path.join(root, "catalog/ecosystem.json"), "utf-8"));
  validateGraph(nodes);

  for (const [key, fact] of Object.entries(sourceFacts(root))) {
    const node = nodes.find((entry) => entry.id === key);

    if (!node) {
      throw new Error(`Missing ecosystem source ${key}`);
    }

    Object.assign(node, fact);

    if (fact.members) {
      checkMembership(node, nodes);
    }
  }

  for (const node of nodes.filter((entry) => entry.kind === "Skill")) {
    resolveSkill(root, node);
  }

  updateStandalone(nodes);

  return nodes;
};
