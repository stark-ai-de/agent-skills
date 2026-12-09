#!/usr/bin/env node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

import {
  discoverDrawioCandidates,
  inspectDrawioExecutable,
  supportsDescriptorAnchoredChild,
} from "./render-drawio.mjs";
import { drawioCapabilities } from "./lib/render-command.mjs";
import { candidateAvailable } from "./lib/render-executable-permissions.mjs";
import { unavailableSmoke } from "./lib/render-discovery-diagnostics.mjs";
import { resolveCommandPath } from "./lib/resolve-command-path.mjs";
import { CHROMIUM_VERSION } from "./lib/raster-browser.mjs";
import {
  MAX_COMMAND_OUTPUT_CHARS as MAX_OUTPUT_CHARS,
  capabilityRedaction,
  commandOutput,
  truncateDiagnostic as truncate,
} from "./lib/render-command-diagnostics.mjs";

const { redactPath, redactCommand, redactEndpoint, redactDistro, redactDiagnostic } =
  capabilityRedaction;

const MAX_SPAWN_OUTPUT_CHARS = 64 * 1024;
const MAX_CANDIDATES = 12;
const SMOKE_TIMEOUT_MS = 5000;
const SCHEMA_VERSION = 1;
const {
  drawioHelp,
  formatCapabilities,
  formats: DRAWIO_FORMATS,
  validateSmokeArtifact,
} = drawioCapabilities;
const SMOKE_DRAWIO_SOURCE = `<mxfile host="app.diagrams.net"><diagram name="Capability probe"><mxGraphModel dx="800" dy="600" grid="1" gridSize="8" page="1" pageScale="1" pageWidth="827" pageHeight="1169"><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="probe" value="Capability probe" style="rounded=1;whiteSpace=wrap;html=1;" vertex="1" parent="1"><mxGeometry x="40" y="40" width="180" height="60" as="geometry"/></mxCell></root></mxGraphModel></diagram></mxfile>`;

const BROWSER_COMMANDS = [
  "chromium",
  "chromium-browser",
  "google-chrome",
  "google-chrome-stable",
  "chrome",
  "msedge",
  "firefox",
];

const PACKAGE_COMMANDS = ["pnpm", "npm", "yarn", "bun", "nix"];
const MCP_PACKAGE_CANDIDATES = ["@drawio/mcp", "drawio-mcp-server", "@next-ai-drawio/mcp-server"];

const executableInfo = function executableInfo(
  command,
  { args = ["--version"], env = process.env, timeout = 2000, runProbe = true } = {},
) {
  const commandOptions = {
    pathValue: env.PATH ?? process.env.PATH ?? "",
    platform: process.platform,
    pathext: env.PATHEXT,
  };

  const resolved = resolveCommandPath(command, commandOptions);
  const descriptor = inspectDrawioExecutable(command, commandOptions);

  const available = Boolean(descriptor.executable && !descriptor.stale);

  const result = {
    command: redactCommand(command),
    path: redactPath(descriptor.resolvedPath || resolved),
    terminalPath: redactPath(descriptor.terminalPath),
    available,
    status: available ? "indeterminate" : "missing",
    executable: Boolean(descriptor.executable),
    stale: Boolean(descriptor.stale),
    version: null,
    diagnostics: descriptor.diagnostics?.map((item) => redactDiagnostic(item)).slice(0, 4) || [],
  };

  if (!result.available || !runProbe || descriptor.crossBoundary) {
    return result;
  }

  const probeCommand =
    descriptor.probeCommand ||
    (/^node(?:\.exe)?$/iu.test(path.basename(command)) ? process.execPath : command);

  const probe = spawnSync(probeCommand, args, {
    encoding: "utf-8",
    env,
    timeout,
    maxBuffer: MAX_SPAWN_OUTPUT_CHARS,
  });

  if (!probe.error && probe.status === 0) {
    result.status = "available";
    result.version = redactDiagnostic(
      commandOutput(probe, MAX_OUTPUT_CHARS, { stdoutFirst: true }),
    );
  } else if (probe.error?.code === "ETIMEDOUT") {
    result.diagnostics.push("version probe timed out");
  } else if (probe.error) {
    result.diagnostics.push(`version probe failed for ${redactCommand(command)}`);
  } else {
    result.diagnostics.push(`version probe exited ${probe.status}`);
  }

  return result;
};

export const parseArgs = function parseArgs(argv) {
  let json = false;

  for (const arg of argv) {
    if (arg === "--json") {
      json = true;
    } else if (arg === "--help" || arg === "-h") {
      return { help: true, json };
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return { help: false, json };
};

export const probeRuntime = function probeRuntime(command, { env = process.env } = {}) {
  const result = executableInfo(command, { env });

  return {
    ...result,
    name: redactCommand(command),
    platform: process.platform,
    arch: process.arch,
  };
};

export const probePython = function probePython({ env = process.env } = {}) {
  const result = probeRuntime("python3", { env });

  return { ...result, validatorAvailable: result.status === "available" };
};

export const probeNode = function probeNode({ env = process.env } = {}) {
  const result = probeRuntime("node", { env });
  const majorMatch = result.version?.match(/(?:^|\s)v?(?<major>\d+)(?:\.|\s|$)/u);
  const major = majorMatch ? Number(majorMatch[1]) : null;

  return {
    ...result,
    requiredMajor: 18,
    major,
    supported: Boolean(result.status === "available" && major >= 18),
  };
};

const smokeDrawioCandidate = function smokeDrawioCandidate(command, { env = process.env } = {}) {
  const result = {
    available: false,
    status: "indeterminate",
    attempted: false,
    formats: { png: null, svg: null },
    diagnostics: [],
  };

  let temporaryDirectory = null;

  try {
    temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "drawio-capability-probe-"));
    const input = path.join(temporaryDirectory, "probe.drawio");
    fs.writeFileSync(input, SMOKE_DRAWIO_SOURCE, "utf-8");

    for (const format of ["png", "svg"]) {
      const output = path.join(temporaryDirectory, `probe.${format}`);

      const args = [
        "-x",
        "-f",
        format,
        ...(format === "png" ? ["-s", "1", "-b", "0"] : ["--svg-theme", "dark", "-e", "-b", "0"]),
        "-o",
        output,
        input,
      ];

      result.attempted = true;

      const smoke = spawnSync(command, args, {
        cwd: temporaryDirectory,
        encoding: "utf-8",
        env,
        timeout: SMOKE_TIMEOUT_MS,
        maxBuffer: MAX_SPAWN_OUTPUT_CHARS,
      });

      if (smoke.error || smoke.status !== 0) {
        result.status = "rejected";
        result.formats[format] = false;
        let detail = smoke.error ? "failed" : `exited ${smoke.status}`;
        detail = smoke.error?.code === "ETIMEDOUT" ? "timed out" : detail;

        result.diagnostics.push(
          `${format} smoke probe ${detail}`,
          commandOutput(smoke, MAX_OUTPUT_CHARS, { stdoutFirst: true }),
        );
        break;
      }

      try {
        validateSmokeArtifact(output, format);
      } catch (error) {
        result.status = "rejected";
        result.formats[format] = false;
        result.diagnostics.push(`${format} smoke artifact rejected`, error.message);
        break;
      }

      result.formats[format] = true;
    }

    if (result.formats.png === true && result.formats.svg === true) {
      result.available = true;
      result.status = "available";
      result.diagnostics = [];
    }
  } catch (error) {
    result.status = "indeterminate";
    result.diagnostics.push("temporary format smoke probe could not run", error.message);
  } finally {
    if (temporaryDirectory) {
      try {
        fs.rmSync(temporaryDirectory, { recursive: true, force: true });
      } catch (error) {
        result.available = false;
        result.status = "indeterminate";
        result.diagnostics.push(
          "temporary format smoke artifacts could not be removed",
          error.message,
        );
      }
    }
  }

  result.diagnostics = result.diagnostics
    .filter(Boolean)
    .map((item) => redactDiagnostic(item))
    .slice(0, 6);

  return result;
};

const serialiseDrawioCandidate = function serialiseDrawioCandidate(
  candidate,
  { env = process.env } = {},
) {
  const { command } = candidate;
  const versionProbe = candidate.versionProbe || null;
  const version = executableInfo(command, { env, runProbe: false });
  const available = candidateAvailable(candidate, "crossBoundary");

  const help =
    available && !candidate.crossBoundary
      ? drawioHelp(command, env, MAX_SPAWN_OUTPUT_CHARS)
      : { text: "", status: null, diagnostics: [] };

  const capabilities = formatCapabilities(help.text, help.status === 0);
  const nativeEligible = supportsDescriptorAnchoredChild(candidate);

  const smoke =
    available && nativeEligible
      ? smokeDrawioCandidate(command, { env })
      : unavailableSmoke(candidate, available);

  const formats = { ...capabilities.formats };

  for (const format of ["png", "svg"]) {
    if (smoke.formats[format] !== null) {
      formats[format] = smoke.formats[format];
    }
  }

  const transactional = Boolean(available && nativeEligible && smoke.status === "available");

  return {
    command: redactCommand(command),
    source: candidate.source,
    path: redactPath(candidate.resolvedPath),
    terminalPath: redactPath(candidate.terminalPath),
    chainLength: Array.isArray(candidate.chain) ? candidate.chain.length : 0,
    executable: Boolean(candidate.executable),
    available,
    stale: Boolean(candidate.stale),
    wrapper: Boolean(candidate.wrapper),
    windows: Boolean(candidate.windows),
    fileKind: candidate.fileKind || "unknown",
    shebang: candidate.shebang ? redactDiagnostic(candidate.shebang) : null,
    wrapperReasons: candidate.wrapperReasons?.map((reason) => truncate(reason)).slice(0, 6) || [],
    platform: process.platform,
    version: redactDiagnostic(version.version || versionProbe),
    versionProbeStatus: candidate.versionProbeStatus ?? null,
    probes: { version: "--version", help: "--help", smoke: ["png", "svg"] },
    helpStatus: help.status,
    smoke,
    diagnostics: [
      ...(candidate.diagnostics || []),
      ...(version.diagnostics || []),
      ...help.diagnostics,
      ...smoke.diagnostics,
    ]
      .map((item) => redactDiagnostic(item))
      .slice(0, 8),
    capabilities: {
      ...capabilities,
      formats,
      formatList: DRAWIO_FORMATS.filter((format) => formats[format]),
      rawCli: available,
      transactional,
      smoke: { png: smoke.formats.png, svg: smoke.formats.svg },
    },
  };
};

export const probeDrawio = function probeDrawio({ env = process.env } = {}) {
  const discovery = discoverDrawioCandidates({
    env,
    pathValue: env.PATH ?? process.env.PATH ?? "",
  });

  const candidates = discovery
    .slice(0, MAX_CANDIDATES)
    .map((candidate) => serialiseDrawioCandidate(candidate, { env }));

  const selected =
    candidates.find((candidate) => candidate.available && candidate.capabilities.transactional) ||
    candidates.find((candidate) => candidate.available) ||
    null;

  const raw = candidates.filter(
    (candidate) => candidate.available && !candidate.capabilities.transactional,
  );

  const formats = Object.fromEntries(
    DRAWIO_FORMATS.map((format) => [format, selected?.capabilities.formats[format] ?? null]),
  );

  let reason = "No Linux-native direct executable was found";

  if (selected?.capabilities.transactional) {
    reason =
      "Linux-native executable passed temporary PNG/SVG smoke checks and supports descriptor-anchored staging";
  } else if (
    candidates.some(
      (candidate) => candidate.smoke.attempted && candidate.smoke.status === "rejected",
    )
  ) {
    reason = "A draw.io candidate was found, but temporary PNG/SVG smoke checks did not pass";
  }

  return {
    selected,
    candidates,
    transactional: {
      available: Boolean(selected?.available && selected?.capabilities.transactional),
      candidate: selected?.command || null,
      reason,
    },
    raw: {
      available: raw.length > 0,
      candidates: raw.map((candidate) => candidate.command),
      retainedForManualExport: raw.length > 0,
    },
    formats,
  };
};

const findBrowserCandidates = function findBrowserCandidates({ env = process.env } = {}) {
  const configured = ["SVG_RASTER_BROWSER", "AGENT_BROWSER_EXECUTABLE_PATH"].find(
    (name) => env[name],
  );

  const values = configured
    ? [{ command: env[configured], source: `env:${configured}` }]
    : BROWSER_COMMANDS.map((command) => ({ command, source: "PATH" }));

  const seen = new Set();
  const candidates = [];

  for (const item of values) {
    if (seen.has(item.command)) {
      continue;
    }

    seen.add(item.command);
    const result = executableInfo(item.command, { env, args: ["--version"] });

    if (result.available || item.source.startsWith("env:")) {
      candidates.push({ ...result, source: item.source });
    }
  }

  return candidates.slice(0, MAX_CANDIDATES);
};

export const probeBrowser = function probeBrowser({ env = process.env } = {}) {
  const candidates = findBrowserCandidates({ env }).map((candidate) => {
    let status = "missing";

    if (candidate.available) {
      status = CHROMIUM_VERSION.test(candidate.version || "") ? "present" : "indeterminate";
    }

    return { ...candidate, status };
  });

  const selected = candidates.find((candidate) => candidate.status === "present") || null;
  let status = "missing";

  if (selected) {
    status = "present";
  } else if (candidates.some((candidate) => candidate.status === "indeterminate")) {
    status = "indeterminate";
  }

  return {
    available: Boolean(selected),
    status,
    selected,
    candidates,
    fixedThemeRasterization: {
      available: Boolean(selected),
      browser: selected?.command || null,
      approval: "local-browser-path-only",
    },
  };
};

export const probeAgentBrowser = function probeAgentBrowser({ env = process.env } = {}) {
  const result = executableInfo("agent-browser", { env, args: ["--version"] });
  let help = "";

  if (result.available) {
    const helpResult = spawnSync("agent-browser", ["--help"], {
      encoding: "utf-8",
      env,
      timeout: 2000,
      maxBuffer: MAX_SPAWN_OUTPUT_CHARS,
    });

    help = commandOutput(helpResult, MAX_OUTPUT_CHARS, { stdoutFirst: true });
  }

  let status = "indeterminate";

  if (result.status === "missing") {
    status = "missing";
  } else if (result.status === "available" && result.version) {
    status = "present";
  }

  return {
    ...result,
    status,
    command: result.command || "agent-browser",
    browserExecutableReuse: Boolean(env.AGENT_BROWSER_EXECUTABLE_PATH),
    skillsCoreHint: /skills\s+get\s+core/u.test(help),
  };
};

const commandExists = function commandExists(command, env = process.env) {
  return Boolean(
    resolveCommandPath(command, {
      pathValue: env.PATH ?? process.env.PATH ?? "",
      platform: process.platform,
      pathext: env.PATHEXT,
    }),
  );
};

export const probePackageManagers = function probePackageManagers({ env = process.env } = {}) {
  const candidates = PACKAGE_COMMANDS.flatMap((command) => {
    const result = executableInfo(command, { env, args: ["--version"] });

    return result.status === "available" ? [{ name: command, ...result }] : [];
  });

  let active = null;
  const userAgent = env.npm_config_user_agent || env.NPM_CONFIG_USER_AGENT || "";
  const userAgentMatch = userAgent.match(/^(?<manager>pnpm|npm|yarn|bun)\//iu);

  if (userAgentMatch) {
    active = userAgentMatch[1].toLowerCase();
  }

  if (!active) {
    try {
      const packageJson = JSON.parse(
        fs.readFileSync(path.join(process.cwd(), "package.json"), "utf-8"),
      );

      active = packageJson.packageManager?.split("@")[0] || null;
    } catch {
      active = null;
    }
  }

  if (!active) {
    active =
      candidates.find((candidate) => candidate.name !== "nix")?.name || candidates[0]?.name || null;
  }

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

export const probeDrawioToolset = function probeDrawioToolset({ env = process.env } = {}) {
  const runtime = {
    python: probePython({ env }),
    node: probeNode({ env }),
  };

  let procVersion = "";

  try {
    procVersion = fs.readFileSync("/proc/version", "utf-8");
  } catch {
    procVersion = "";
  }

  return {
    schemaVersion: SCHEMA_VERSION,
    generatedBy: "probe-drawio-toolset",
    receipt: {
      kind: "sanitized-capability-receipt",
      deterministic: true,
      paths: "redacted",
    },
    platform: {
      nodePlatform: process.platform,
      arch: process.arch,
      osRelease: truncate(os.release()),
      wsl: Boolean(env.WSL_DISTRO_NAME || /microsoft|wsl/iu.test(procVersion)),
      distro: redactDistro(env.WSL_DISTRO_NAME),
    },
    runtime,
    drawio: probeDrawio({ env }),
    browser: probeBrowser({ env }),
    agentBrowser: probeAgentBrowser({ env }),
    mcp: probeMcp({ env }),
    hostedPreview: probeHostedPreview({ env }),
    packageManagers: probePackageManagers({ env }),
    nixProposal: probeNixProposal({ env }),
  };
};

const USAGE = "Usage: node scripts/probe-drawio-toolset.mjs [--json]";

const humanReceipt = function humanReceipt(report) {
  const { python } = report.runtime;
  const { node } = report.runtime;
  let nodeStatus = "unavailable";

  if (node.supported) {
    nodeStatus = node.version || "available";
  } else if (node.status === "indeterminate") {
    nodeStatus = "indeterminate";
  } else if (node.available) {
    nodeStatus = "unsupported (<18)";
  }

  const lines = [
    "sanitized capability receipt:",
    `platform: ${report.platform.nodePlatform}/${report.platform.arch}${report.platform.wsl ? " (WSL)" : ""}`,
    `python3: ${python.status === "available" ? python.version || "available" : python.status}`,
    `node: ${nodeStatus}`,
    `draw.io: ${report.drawio.selected?.command || "not found"} (version probe: --version)`,
    `transactional renderer: ${report.drawio.transactional.available ? "available" : "unavailable"}`,
    `raw/manual candidates: ${report.drawio.raw.candidates.length || "none"}`,
    `browser: ${report.browser.selected?.command || "not found"}`,
    `agent-browser: ${report.agentBrowser.available ? report.agentBrowser.version || "available" : "unavailable"}`,
    `MCP hosted preview: ${report.mcp.hosted.configured ? "configured (approval required)" : "not configured"}`,
    `package manager: ${report.packageManagers.active || "not detected"}`,
    `Nix proposal: ${report.nixProposal.userProfile.command} (proposal only)`,
  ];

  return lines.join("\n");
};

export const main = function main(argv = process.argv.slice(2), env = process.env) {
  let args;

  try {
    args = parseArgs(argv);
  } catch (error) {
    console.error(error.message);
    console.error(USAGE);

    return 2;
  }

  if (args.help) {
    console.log(USAGE);

    return 0;
  }

  const report = probeDrawioToolset({ env });

  if (args.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(humanReceipt(report));
  }

  return 0;
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = main();
}
