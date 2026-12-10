export const parseVisualEvalArgs = (argv, handlers) => {
  const args = { caseFile: null, artifactsDir: null };

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];

    if (argument === "--case" || argument === "--artifacts-dir") {
      index += 1;
      const value = handlers.readValue(argv, index, argument);

      args[argument === "--case" ? "caseFile" : "artifactsDir"] = value;
    } else {
      handlers.otherArgument(argument);
    }
  }

  if (args.artifactsDir && !args.caseFile) {
    handlers.fail("--artifacts-dir requires --case so assertions are evaluated against one case");
  }

  return args;
};

export const handleVisualEvalOption = (argument, printHelp, fail) => {
  if (argument === "--help" || argument === "-h") {
    printHelp();
    process.exit(0);
  }

  fail(`Unknown argument: ${argument}`);
};
