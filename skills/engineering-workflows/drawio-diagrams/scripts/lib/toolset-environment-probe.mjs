import fs from "node:fs";
import path from "node:path";
import { resolveCommandPath } from "./resolve-command-path.mjs";
import { capabilityRedaction } from "./render-command-diagnostics.mjs";
import { executableInfo } from "./toolset-runtime-probe.mjs";

const { redactEndpoint } = capabilityRedaction;

const PACKAGE_COMMANDS = ["pnpm", "npm", "yarn", "bun", "nix"];
const MCP_PACKAGE_CANDIDATES = ["@drawio/mcp", "drawio-mcp-server", "@next-ai-drawio/mcp-server"];

const commandExists = function commandExists(command, env = process.env) {
  return Boolean(
    resolveCommandPath(command, {
      pathValue: env.PATH ?? process.env.PATH ?? "",
      platform: process.platform,
      pathext: env.PATHEXT,
    }),
  );
};

const configuredPackageManager = () => {
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(process.cwd(), "package.json"), "utf-8"));

    return manifest.packageManager?.split("@")[0] || null;
  } catch {
    return null;
  }
};

const packageManagerFromAgent = (env) => {
  const userAgent = env.npm_config_user_agent || env.NPM_CONFIG_USER_AGENT || "";
  const match = userAgent.match(/^(?<manager>pnpm|npm|yarn|bun)\//iu);

  return match?.groups.manager.toLowerCase();
};

const activePackageManager = (candidates, env) =>
  packageManagerFromAgent(env) ||
  configuredPackageManager() ||
  candidates.find((candidate) => candidate.name !== "nix")?.name ||
  candidates[0]?.name ||
  null;

export const probePackageManagers = function probePackageManagers({ env = process.env } = {}) {
  const candidates = PACKAGE_COMMANDS.flatMap((command) => {
    const result = executableInfo(command, { env, args: ["--version"] });

    return result.status === "available" ? [{ name: command, ...result }] : [];
  });

  const active = activePackageManager(candidates, env);
  let nix = candidates.find((candidate) => candidate.name === "nix");

  if (!nix) {
    const available = commandExists("nix", env);

    nix = {
      name: "nix",
      available,
      status: available ? "indeterminate" : "missing",
    };
  }

  return {
    active,
    candidates,
    nix,
  };
};

export const probeMcp = function probeMcp({ env = process.env } = {}) {
  const npxAvailable = commandExists("npx", env);
  const configuredEndpoint = env.DRAWIO_MCP_URL || env.MCP_DRAWIO_URL || null;

  return {
    local: {
      available: false,
      status: "indeterminate",
      npx: npxAvailable,
      packages: MCP_PACKAGE_CANDIDATES,
      installRequired: true,
      configuredEndpoint: redactEndpoint(configuredEndpoint),
    },
    hosted: {
      configured: Boolean(configuredEndpoint),
      endpoint: configuredEndpoint ? redactEndpoint(configuredEndpoint) : "https://mcp.draw.io/mcp",
      available: configuredEndpoint ? true : null,
      status: configuredEndpoint ? "present" : "indeterminate",
      requiresApproval: true,
      contentTransfer: "diagram XML may be sent to the hosted endpoint",
    },
  };
};

export const probeHostedPreview = function probeHostedPreview({ env = process.env } = {}) {
  const configured = env.DRAWIO_HOSTED_PREVIEW_URL || env.DRAWIO_MCP_URL || null;

  return {
    ...(configured
      ? {
          available: true,
          status: "present",
          endpoint: redactEndpoint(configured),
          mode: "configured-hosted",
        }
      : {
          available: null,
          status: "indeterminate",
          endpoint: "https://app.diagrams.net/",
          mode: "browser-url-fallback",
        }),
    requiresApproval: true,
    sensitiveDiagramWarning: "Hosted previews and browser URL fragments can expose diagram content",
  };
};

export const probeNixProposal = function probeNixProposal({ env = process.env } = {}) {
  const nix = executableInfo("nix", { env, args: ["--version"] });
  const nixOs = fs.existsSync("/etc/NIXOS") || Boolean(env.NIXOS_VERSION) || Boolean(env.NIX_PATH);

  return {
    nixOs,
    available: nix.status === "available",
    userProfile: {
      proposal: "nix profile install nixpkgs#drawio",
      command: "nix profile install nixpkgs#drawio",
      package: "nixpkgs#drawio",
      appliesTo: "current-user",
      approvalRequired: true,
      executed: false,
    },
  };
};
