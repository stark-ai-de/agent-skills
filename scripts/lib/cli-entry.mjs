import path from "node:path";
import { pathToFileURL } from "node:url";

export const isMainModule = (moduleUrl) =>
  Boolean(process.argv[1] && moduleUrl === pathToFileURL(path.resolve(process.argv[1])).href);

export const runCliWhenInvoked = async (moduleUrl, runCli, errorPrefix = "") => {
  if (!isMainModule(moduleUrl)) {
    return;
  }

  try {
    await runCli();
  } catch (error) {
    console.error(`${errorPrefix}${error.message}`);
    process.exitCode = 1;
  }
};
