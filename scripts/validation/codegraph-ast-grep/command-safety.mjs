import {
  foldYamlBlockScalars,
  stripSerializedConfigComments,
  stripShellComment,
} from "./command-comments.mjs";
import { looksLikeSerializedConfig, normalizeCommandText } from "./command-input.mjs";
import { pipelineRunsShell } from "./command-pipeline-matching.mjs";
import { asciiLower, pipelineFindings } from "./command-safety-pipelines.mjs";
import {
  powerShellScriptHasDirectDownloadExpression,
  shellScriptHasDirectDownloadExecution,
} from "./direct-download-checks.mjs";
import { shellTokens } from "./shell-command-tokens.mjs";
import { unwrapShellCommand } from "./shell-command-wrappers.mjs";
import { executableSubstitutionBodies } from "./shell-expansions.mjs";
import { heredocExpansionBodies, stripShellHeredocs } from "./shell-heredocs.mjs";
import {
  collectJsonCommandSpecs,
  parseStructuredJsonConfig,
} from "./structured-command-config.mjs";

const serializedLanguages = new Set(["json", "jsonc", "toml", "yaml", "yml"]);
const genericLanguages = new Set(["", "text", "plaintext", "config", "conf"]);
const shells = new Set(["sh", "bash", "zsh", "dash", "ksh"]);
const powerShells = new Set(["pwsh", "powershell"]);
const commandFlags = new Set(["-c", "--command", "-command"]);

const sourcePattern =
  /git\+(?:https?|ssh|git):\/\/(?:git@)?github\.com(?::443)?\/ast-grep\/ast-grep-mcp(?:\.git)?(?:@(?<revision>[^\s"'`,\]}]+))?/gu;

const unpinnedAstGrepSourceFindings = (text) =>
  asciiLower(text)
    .matchAll(sourcePattern)
    .filter((match) => {
      const [revision] = (match.groups.revision ?? "").split(/[?#]/u, 1);

      return !/^[0-9a-f]{40}$/u.test(revision);
    })
    .map(() => "unpinned-ast-grep-mcp-git-source")
    .toArray();

const structuredScriptFindings = (spec) => {
  const command = unwrapShellCommand([spec.command, ...spec.args]);
  const flagIndex = spec.args.findIndex((argument) => commandFlags.has(argument.toLowerCase()));
  const script = spec.args[flagIndex + 1];

  if (flagIndex === -1 || script === undefined) {
    return [];
  }

  if (powerShells.has(command)) {
    return commandSafetyFindings(script, "powershell");
  }

  if (!shells.has(command)) {
    return [];
  }

  const findings = commandSafetyFindings(script, "bash");

  if (/^\s*\$\([^\n)]*\b(?:curl|wget)(?:\.exe)?\b[^\n)]*\)\s*(?:;|$)/u.test(asciiLower(script))) {
    findings.push("download-to-shell-execution");
  }

  return findings;
};

const structuredJsonSafetyFindings = (value) => {
  const { specs, sourceValues } = collectJsonCommandSpecs(value);

  return [
    ...new Set([
      ...specs.flatMap(structuredScriptFindings),
      ...unpinnedAstGrepSourceFindings(sourceValues.join("\n")),
    ]),
  ];
};

const preprocess = (text, language, configLanguage) => {
  const commandText = configLanguage
    ? stripSerializedConfigComments(text, language)
    : stripShellHeredocs(text, pipelineRunsShell).split(/\r?\n/u).map(stripShellComment).join("\n");

  return language === "yaml" || language === "yml"
    ? foldYamlBlockScalars(commandText)
    : commandText;
};

const shellFindings = (text, commandText, normalized) => {
  const findings = [];

  if (shellScriptHasDirectDownloadExecution(normalized)) {
    findings.push("download-to-shell-execution");
  }

  if (powerShellScriptHasDirectDownloadExpression(normalized)) {
    findings.push("download-to-powershell-expression");
  }

  const sourceScanText = normalized.split(/\r?\n/u).flatMap(shellTokens).join(" ");
  findings.push(...unpinnedAstGrepSourceFindings(sourceScanText));

  const bodies = [
    ...executableSubstitutionBodies(commandText),
    ...heredocExpansionBodies(text).flatMap(executableSubstitutionBodies),
  ];

  for (const body of bodies) {
    findings.push(...commandSafetyFindings(body, "bash"));
  }

  return findings;
};

export const commandSafetyFindings = (text, language = "") => {
  const configLanguage =
    serializedLanguages.has(language) ||
    (genericLanguages.has(language) && looksLikeSerializedConfig(text));

  if (configLanguage) {
    const structuredJson = parseStructuredJsonConfig(text);

    if (structuredJson !== null) {
      return structuredJsonSafetyFindings(structuredJson);
    }
  }

  const commandText = preprocess(text, language, configLanguage);
  const normalized = normalizeCommandText(commandText, configLanguage);
  const pipelines = pipelineFindings(normalized, configLanguage);

  const rest = configLanguage
    ? unpinnedAstGrepSourceFindings(normalized)
    : shellFindings(text, commandText, normalized);

  return [...new Set([...pipelines, ...rest])];
};
