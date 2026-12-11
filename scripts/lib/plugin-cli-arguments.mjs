import path from "node:path";
import { rawArgument } from "./cli-arguments.mjs";

export const rootArgument = (argv) => path.resolve(rawArgument(argv, "--root", process.cwd()));

export const projectionArguments = (argv) => ({
  check: argv.includes("--check"),
  root: rootArgument(argv),
  target: rawArgument(argv, "--target"),
});

export const pathArgument = (argv, name, fallback) => {
  const index = argv.indexOf(name);

  return index === -1 ? fallback() : path.resolve(argv[index + 1]);
};

export const profileArgument = (argv) => {
  const profile = rawArgument(argv, "--profile");

  if (argv.includes("--profile") && (!profile || profile.startsWith("--"))) {
    throw new Error("--profile requires a profile id");
  }

  return profile;
};
