import { pipelineHas, pipelineHasCommands } from "./command-pipeline-matching.mjs";

export const asciiLower = (text) =>
  text.replaceAll(/[A-Z]/gu, (character) => character.toLowerCase());

const downloader = { pattern: /\b(?:curl|wget)\b/u, names: new Set(["curl", "wget"]) };

const shell = {
  pattern: /\b(?:sh|bash|zsh|dash|ksh)\b/u,
  names: new Set(["sh", "bash", "zsh", "dash", "ksh"]),
};

const powerShell = {
  pattern: /\b(?:pwsh|powershell(?:\.exe)?)\b/u,
  names: new Set(["pwsh", "powershell", "powershell.exe"]),
};

const powerShellDownloader = {
  pattern: /\b(?:irm|iwr|invoke-restmethod|invoke-webrequest)\b/u,
  names: new Set(["irm", "iwr", "invoke-restmethod", "invoke-webrequest"]),
};

const expression = {
  pattern: /\b(?:iex|invoke-expression)\b/u,
  names: new Set(["iex", "invoke-expression"]),
};

export const pipelineFindings = (text, configLanguage) => {
  const input = configLanguage ? asciiLower(text) : text;

  const has = (source, sink) =>
    configLanguage
      ? pipelineHas(input, source.pattern, sink.pattern, false)
      : pipelineHasCommands(input, source.names, sink.names);

  const findings = [];

  if (has(downloader, shell)) {
    findings.push("pipe-to-shell");
  }

  if (has(downloader, powerShell)) {
    findings.push("pipe-to-powershell");
  }

  if (has(powerShellDownloader, expression) || (!configLanguage && has(downloader, expression))) {
    findings.push("download-to-powershell-expression");
  }

  return findings;
};
