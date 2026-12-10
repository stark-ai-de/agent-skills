import { spawnSync } from "node:child_process";

const formatOptions = {
  png: ["-s", "1"],
  svg: ["--svg-theme", "dark", "-e"],
};

export const spawnFormatProbe = (command, { format, input, output, temporaryDirectory, env }) =>
  spawnSync(
    command,
    ["-x", "-f", format, ...formatOptions[format], "-b", "0", "-o", output, input],
    {
      cwd: temporaryDirectory,
      encoding: "utf-8",
      env,
      timeout: 5000,
      maxBuffer: 64 * 1024,
    },
  );
