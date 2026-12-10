import path from "node:path";

export const inputFileArgument = (usage) => {
  const [input] = process.argv.slice(2);

  if (!input || input === "--help" || input === "-h") {
    console.error(usage());
    process.exit(input ? 0 : 2);
  }

  return path.resolve(input);
};
