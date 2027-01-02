import { readFileSync } from "node:fs";
import { transformMarkdown } from "./index.js";
import { DEFAULT_FORMATTING_OPTIONS } from "./prompt.js";
import type { Parsed } from "./cli-arguments.js";
import type { HumanOutput } from "./cli-output.js";

type Print = (result: HumanOutput, json: boolean) => void;

type InputError = (command: string | null, message: string) => HumanOutput;

const unsupportedOptions = (parsed: Parsed): boolean =>
  Boolean(parsed.agent ?? parsed.scope ?? parsed.configRoot ?? parsed.strategy ?? parsed.dryRun);

const readInput = async (source: string | undefined): Promise<string> => {
  if (source !== undefined && source !== "-") {
    return readFileSync(source, "utf-8");
  }

  const chunks: Buffer[] = [];

  for await (const chunk of process.stdin) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
  }

  return Buffer.concat(chunks).toString("utf-8");
};

const inputLabel = (source: string | undefined): string =>
  source !== undefined && source !== "-"
    ? `Cannot read input file: ${source}`
    : "Cannot read standard input";

const formatStatus = (changed: boolean, skippedReason: string | undefined): string => {
  if (skippedReason !== undefined) {
    return "skipped";
  }

  return changed ? "formatted" : "unchanged";
};

const receipt = (
  options: { prefixRatio: number; minWordLength: number },
  input: string,
  transformed: { markdown: string; changed: boolean; skippedReason?: string | undefined },
): HumanOutput => {
  const output: HumanOutput = {
    schemaVersion: 1,
    operation: "format",
    status: formatStatus(transformed.changed, transformed.skippedReason),
    options,
    changed: transformed.changed,
    inputBytes: Buffer.byteLength(input, "utf-8"),
    outputBytes: Buffer.byteLength(transformed.markdown, "utf-8"),
    markdown: transformed.markdown,
  };

  if (transformed.skippedReason !== undefined) {
    output.skippedReason = transformed.skippedReason;
  }

  return output;
};

export const runFormatCommand = async (
  parsed: Parsed,
  print: Print,
  inputError: InputError,
): Promise<number> => {
  if (unsupportedOptions(parsed)) {
    print(
      inputError(
        "format",
        "format accepts only formatting options, --json and one optional input path",
      ),
      parsed.json,
    );

    return 2;
  }

  let markdown: string;

  try {
    markdown = await readInput(parsed.input);
  } catch {
    print(inputError("format", inputLabel(parsed.input)), parsed.json);

    return 2;
  }

  const options = { ...DEFAULT_FORMATTING_OPTIONS, ...parsed.options };

  const transformed = transformMarkdown(
    markdown,
    { enabled: true, ...options },
    { isStreaming: false },
  );

  if (parsed.json) {
    print(receipt(options, markdown, transformed), true);
  } else {
    process.stdout.write(transformed.markdown);
  }

  return 0;
};
