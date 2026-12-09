import { splitPipeline, splitShellControlCommands } from "./shell-command-boundaries.mjs";
import { stageCommandCandidates } from "./shell-command-wrappers.mjs";
import { substitutionIsUnescaped } from "./shell-expansions.mjs";

export const downloaderNames = new Set(["curl", "wget"]);

const substitutionRunsDownloader = (content) =>
  splitShellControlCommands(content)
    .flatMap((command) => splitPipeline(command, true))
    .flatMap((stage) => stageCommandCandidates(stage, "source"))
    .some((command) => downloaderNames.has(command));

const substitutionPatterns = [/\$\((?!\()(?<body>[^\n)]*)\)/gu, /`(?<body>[^`\n]*)`/gu];

const downloadSubstitutions = (text) =>
  substitutionPatterns
    .flatMap((pattern) => [...text.matchAll(pattern)])
    .filter((match) => substitutionRunsDownloader(match.groups.body));

const commandStartsWithDownloadSubstitution = (text) =>
  splitShellControlCommands(text).some((command) => {
    const trimmed = command.trim().replace(/^[{(]\s*/u, "");

    return downloadSubstitutions(trimmed).some((match) => match.index === 0);
  });

export const argumentCanInjectShellCode = ({ content, quote }) => {
  if (quote === "'") {
    return commandStartsWithDownloadSubstitution(content);
  }

  const substitutions = downloadSubstitutions(content);

  if (quote !== '"') {
    return substitutions.length > 0;
  }

  if (substitutions.some((match) => substitutionIsUnescaped(content, match.index))) {
    return true;
  }

  return commandStartsWithDownloadSubstitution(
    content.replaceAll(/\\(?<escaped>[$`"\\])/gu, "$<escaped>"),
  );
};
