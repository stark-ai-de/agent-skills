import fs from "node:fs";
import path from "node:path";
import { isWindowsPath } from "./drawio-command-paths.mjs";
import { truncateDiagnostic } from "./render-command-diagnostics.mjs";
import {
  classifyWindowsCandidate,
  hasExecutePermission,
} from "./render-executable-permissions.mjs";
import { inspectExecutablePrefix } from "./render-executable-prefix.mjs";
import { resolveCommandPath } from "./resolve-command-path.mjs";

const inspectLink = (lexical) => {
  let stat;

  try {
    stat = fs.lstatSync(lexical);
  } catch {
    return { error: `missing executable: ${truncateDiagnostic(lexical)}` };
  }

  const item = { path: lexical, symlink: stat.isSymbolicLink() };

  if (!item.symlink) {
    return { item, stat };
  }

  try {
    const target = fs.readlinkSync(lexical);
    item.target = truncateDiagnostic(target);

    return { item, next: path.resolve(path.dirname(lexical), target) };
  } catch (error) {
    return { item, error: `cannot read symlink: ${truncateDiagnostic(error.message)}` };
  }
};

const followLinks = (initialPath, maxDepth, chain) => {
  const visited = new Set();
  let current = initialPath;

  for (let depth = 0; depth < maxDepth; depth += 1) {
    const lexical = path.resolve(current);

    if (visited.has(lexical)) {
      return { cycle: true };
    }

    visited.add(lexical);
    const step = inspectLink(lexical);

    if (step.item) {
      chain.push(step.item);
    }

    if (!step.next) {
      return step;
    }

    current = step.next;
  }

  return {};
};

const inspectTerminal = (terminal, chain, platform) => {
  const { item, stat } = terminal;

  if (!stat) {
    return {};
  }

  if (!stat.isFile()) {
    return {
      terminalPath: item.path,
      diagnostic: "resolved executable is not a regular file",
    };
  }

  return {
    terminalPath: item.path,
    executable: platform === "win32" || hasExecutePermission(stat.mode),
    ...inspectExecutablePrefix(item.path, chain),
  };
};

const describeResult = (terminal, chain, platform) => {
  const { diagnostic, executable, terminalPath, wrapperReasons, wrapperTarget, fileKind, shebang } =
    {
      executable: false,
      terminalPath: null,
      wrapperReasons: [],
      wrapperTarget: null,
      fileKind: "unknown",
      shebang: null,
      ...inspectTerminal(terminal, chain, platform),
    };

  const diagnostics = [];
  const failure = terminal.error || diagnostic;

  if (terminal.cycle) {
    diagnostics.push("executable symlink chain contains a cycle");
    wrapperReasons.push("symlink cycle");
  }

  if (failure) {
    diagnostics.push(failure);
  } else if (!terminalPath) {
    diagnostics.push("executable symlink chain exceeded the inspection limit");
  }

  if (!executable) {
    diagnostics.push("candidate is not executable");
  }

  return {
    terminalPath,
    executable,
    wrapperReasons,
    wrapperTarget,
    fileKind,
    shebang,
    diagnostics,
    stale: Boolean(failure || !terminalPath),
    wrapper: wrapperReasons.length > 0,
    windows: wrapperReasons.some((reason) =>
      /Windows|marker|\.exe|mnt|cmd|PowerShell/iu.test(reason),
    ),
  };
};

const resolveCandidate = (original, options) => {
  const resolvedInput = resolveCommandPath(original, options);
  const current = resolvedInput || (/[\\/]/u.test(original) ? original : null);

  return { resolvedInput, current };
};

const executableOptions = ({
  pathValue = process.env.PATH || "",
  maxDepth = 12,
  platform = process.platform,
  pathext,
} = {}) => ({ pathValue, maxDepth, platform, pathext });

export const classifyExecutable = (input, options) => {
  const { pathValue, maxDepth, platform, pathext } = executableOptions(options);
  const original = String(input || "");

  if (isWindowsPath(original)) {
    return classifyWindowsCandidate(original, platform);
  }

  const { resolvedInput, current } = resolveCandidate(original, { pathValue, platform, pathext });
  const chain = [];
  const common = { input: original, command: original, chain };

  if (!current) {
    return {
      ...common,
      resolvedPath: null,
      terminalPath: null,
      source: "unknown",
      executable: false,
      stale: true,
      wrapper: false,
      windows: false,
      wrapperReasons: [],
      wrapperTarget: null,
      fileKind: "unknown",
      shebang: null,
      diagnostics: [`not found on PATH: ${truncateDiagnostic(original)}`],
    };
  }

  return {
    ...common,
    resolvedPath: resolvedInput ? path.resolve(resolvedInput) : null,
    source: original === resolvedInput ? "path" : "path-command",
    crossBoundary: false,
    ...describeResult(followLinks(current, maxDepth, chain), chain, platform),
  };
};
