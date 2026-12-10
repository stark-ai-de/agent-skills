import { stripShellComment } from "./command-comments.mjs";
import { splitPipeline } from "./shell-command-boundaries.mjs";
import { stageCommandCandidates } from "./shell-command-wrappers.mjs";

const shellNames = new Set(["sh", "bash", "zsh", "dash", "ksh"]);

const matchesStage = (stage, position, names) =>
  stageCommandCandidates(stage, position).some((command) => names.has(command));

export const pipelineRunsShell = (line) =>
  splitPipeline(stripShellComment(line), true).some((stage) =>
    matchesStage(stage, "sink", shellNames),
  );

const hasCommandPair = (stages, sourceCommands, sinkCommands) => {
  for (let index = 0; index < stages.length - 1; index += 1) {
    if (
      matchesStage(stages[index], "source", sourceCommands) &&
      stages.slice(index + 1).some((stage) => matchesStage(stage, "sink", sinkCommands))
    ) {
      return true;
    }
  }

  return false;
};

export const pipelineHasCommands = (text, sourceCommands, sinkCommands) =>
  text
    .split(/\r?\n/u)
    .some((line) => hasCommandPair(splitPipeline(line, true), sourceCommands, sinkCommands));

export const pipelineHas = (text, sourcePattern, sinkPattern, respectQuotes) =>
  text.split(/\r?\n/u).some((line) => {
    const stages = splitPipeline(line, respectQuotes);
    const sourceIndex = stages.findIndex((stage) => sourcePattern.test(stage));

    return (
      sourceIndex !== -1 && stages.slice(sourceIndex + 1).some((stage) => sinkPattern.test(stage))
    );
  });
