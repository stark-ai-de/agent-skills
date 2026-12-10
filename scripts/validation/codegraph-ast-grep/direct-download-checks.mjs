import { argumentCanInjectShellCode, downloaderNames } from "./download-substitutions.mjs";
import { splitPipeline, splitShellControlCommands } from "./shell-command-boundaries.mjs";
import { shellTokens } from "./shell-command-tokens.mjs";
import { stageCommandCandidates, unwrapShellCommand } from "./shell-command-wrappers.mjs";
import { readShellWord, shellCArgument } from "./shell-word.mjs";

const shellNames = new Set(["sh", "bash", "zsh", "dash", "ksh"]);
const powerShellExpressions = new Set(["iex", "invoke-expression"]);
const powerShellDownloaders = new Set(["irm", "iwr", "invoke-restmethod", "invoke-webrequest"]);

const commandAfterTokenSequence = (tokens, sequences) => {
  for (const sequence of sequences) {
    const start = tokens.findIndex((_, index) =>
      sequence.every((expected, offset) => tokens[index + offset] === expected),
    );

    if (start !== -1) {
      return unwrapShellCommand(tokens.slice(start + sequence.length));
    }
  }

  return "";
};

const shellConsumesDownload = (commandText, tokens) => {
  const commandArgument = shellCArgument(commandText);

  const inputProcessCommand = commandAfterTokenSequence(tokens, [
    ["<", "<", "("],
    ["<", "("],
  ]);

  const hereStringIndex = commandText.indexOf("<<<");

  const hereStringArgument =
    hereStringIndex === -1 ? null : readShellWord(commandText, hereStringIndex + 3);

  return (
    (commandArgument && argumentCanInjectShellCode(commandArgument)) ||
    downloaderNames.has(inputProcessCommand) ||
    (hereStringArgument && argumentCanInjectShellCode(hereStringArgument))
  );
};

const shellSourceConsumesDownload = (commandText, tokens, command) => {
  if (command === "eval") {
    return argumentCanInjectShellCode(readShellWord(commandText, commandText.indexOf("eval") + 4));
  }

  if (command === "source" || command === ".") {
    return downloaderNames.has(commandAfterTokenSequence(tokens, [["<", "("]]));
  }

  return false;
};

const hasDirectDownloadCommand = (commandText) => {
  const command = stageCommandCandidates(commandText, "sink")[0] ?? "";
  const tokens = shellTokens(commandText);

  if (shellNames.has(command)) {
    return shellConsumesDownload(commandText, tokens);
  }

  if (downloaderNames.has(command)) {
    return shellNames.has(
      commandAfterTokenSequence(tokens, [
        [">", ">", "("],
        [">", "("],
      ]),
    );
  }

  return shellSourceConsumesDownload(commandText, tokens, command);
};

export const shellScriptHasDirectDownloadExecution = (text) =>
  text
    .split(/\r?\n/u)
    .flatMap((line) => splitPipeline(line, true))
    .flatMap(splitShellControlCommands)
    .some(hasDirectDownloadCommand);

const isPowerShellDownloadExpression = (text) => {
  const command = stageCommandCandidates(text, "sink")[0] ?? "";

  if (!powerShellExpressions.has(command)) {
    return false;
  }

  return powerShellDownloaders.has(commandAfterTokenSequence(shellTokens(text), [["("]]));
};

export const powerShellScriptHasDirectDownloadExpression = (text) =>
  text.split(/\r?\n/u).flatMap(splitShellControlCommands).some(isPowerShellDownloadExpression);
