import { truncateDiagnostic } from "./diagnostics.mjs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathCandidates } from "./drawio-command-paths.mjs";
import { resolveCommandPath } from "./resolve-command-path.mjs";
import { displayCommand } from "./render-command.mjs";
import { commandOutput, MAX_COMMAND_OUTPUT_CHARS } from "./render-command-diagnostics.mjs";

const probeCandidateVersion = function probeCandidateVersion(candidate) {
  if (!candidate.executable || candidate.stale) {
    return candidate;
  }
  // A direct Windows path is retained as a raw/manual candidate without
  // crossing the WSL boundary merely to prove its version. Shell launchers
  // remain probeable so a WSL bridge can report its raw CLI capability.

  if (candidate.crossBoundary) {
    return candidate;
  }

  const result = spawnSync(candidate.probeCommand || candidate.command, ["--version"], {
    encoding: "utf-8",
    timeout: 2000,
    maxBuffer: MAX_COMMAND_OUTPUT_CHARS,
  });

  candidate.versionProbeStatus = result.error ? null : result.status;
  candidate.versionProbe = commandOutput(result);

  if (result.error) {
    candidate.diagnostics.push(`version probe failed for ${displayCommand(candidate.command)}`);
  } else if (result.status !== 0) {
    candidate.diagnostics.push(`version probe exited ${result.status}`);
  }

  return candidate;
};

const listInputs = function listInputs(context) {
  const { env, pathValue, platform, windowsUsersRoot } = context;
  const inputs = [];

  if (env.DRAWIO_BIN) {
    inputs.push({ input: env.DRAWIO_BIN, source: "configured" });
  }

  for (const input of pathCandidates({ env, pathValue, platform, windowsUsersRoot })) {
    inputs.push({ input, source: "PATH/standard" });
  }

  return inputs;
};

const classifyListedCandidate = function classifyListedCandidate(
  key,
  source,
  classifyExecutable,
  { pathValue, platform, windowsUsersRoot },
) {
  const candidate = classifyExecutable(key, { pathValue, platform });
  candidate.source = source;
  candidate.profilePath = platform !== "win32" && key.startsWith(`${windowsUsersRoot}${path.sep}`);
  candidate.probeCommand =
    /^node(?:\.exe)?$/iu.test(path.basename(key)) && platform === process.platform
      ? process.execPath
      : null;

  return candidate;
};

const keepCandidate = function keepCandidate(candidate) {
  return (
    candidate.source === "configured" ||
    candidate.executable ||
    candidate.terminalPath ||
    (candidate.windows && !candidate.stale)
  );
};

const listedCandidates = function listedCandidates(classifyExecutable, context) {
  const seen = new Set();
  const identities = new Set();
  const candidates = [];

  for (const item of listInputs(context)) {
    const key = String(item.input);

    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    const candidate = classifyListedCandidate(key, item.source, classifyExecutable, context);
    const identity = candidate.terminalPath || candidate.resolvedPath || key;

    if (item.source !== "configured" && identities.has(identity)) {
      continue;
    }

    identities.add(identity);
    probeCandidateVersion(candidate);

    if (keepCandidate(candidate)) {
      candidates.push(candidate);
    }
  }

  return candidates;
};

const appendFallbackCandidates = function appendFallbackCandidates(
  candidates,
  classifyExecutable,
  { pathValue, platform },
) {
  // Command lookup is deliberately last. It is useful for shell aliases or a
  // PATH implementation that does not expose a regular executable to stat().

  for (const command of ["drawio", "diagrams.net"]) {
    const resolvedCommand = resolveCommandPath(command, { pathValue, platform });

    if (
      candidates.some(
        (candidate) =>
          candidate.input === command ||
          (resolvedCommand && candidate.resolvedPath === path.resolve(resolvedCommand)),
      )
    ) {
      continue;
    }

    const probe = spawnSync(command, ["--version"], {
      encoding: "utf-8",
      timeout: 2000,
      maxBuffer: MAX_COMMAND_OUTPUT_CHARS,
    });

    if (!probe.error && probe.status === 0) {
      const candidate = classifyExecutable(command, { pathValue, platform });
      candidate.source = "command-probe";
      candidate.probeCommand =
        /^node(?:\.exe)?$/iu.test(command) && platform === process.platform
          ? process.execPath
          : null;
      candidate.versionProbeStatus = probe.status;
      candidate.versionProbe = truncateDiagnostic(commandOutput(probe));
      candidates.push(candidate);
    }
  }
};

const markAmbiguousProfiles = function markAmbiguousProfiles(candidates) {
  const availableProfiles = candidates.filter(
    (candidate) => candidate.profilePath && candidate.executable && !candidate.stale,
  );

  if (availableProfiles.length > 1) {
    const profiles = availableProfiles
      .map((candidate) => path.basename(candidate.input))
      .join(", ");

    for (const candidate of availableProfiles) {
      candidate.ambiguous = true;
      candidate.diagnostics.push(`ambiguous Windows user profiles: ${profiles}`);
    }
  }
};

export const discoverCandidates = function discoverCandidates(
  classifyExecutable,
  {
    env = process.env,
    pathValue = env.PATH ?? process.env.PATH ?? "",
    platform = process.platform,
    windowsUsersRoot = "/mnt/c/Users",
  } = {},
) {
  const context = { env, pathValue, platform, windowsUsersRoot };
  const candidates = listedCandidates(classifyExecutable, context);
  appendFallbackCandidates(candidates, classifyExecutable, context);
  markAmbiguousProfiles(candidates);

  return candidates;
};
