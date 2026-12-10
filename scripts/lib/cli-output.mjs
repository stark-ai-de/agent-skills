import fs from "node:fs";

export const writeStderr = (lines) => {
  fs.writeSync(process.stderr.fd, `${lines.join("\n")}\n`);
};

export const writeGithubOutput = (filePath, values) => {
  if (!filePath) {
    return;
  }

  const output = Object.entries(values).map(([name, value]) => `${name}=${value}`);

  fs.appendFileSync(filePath, `${output.join("\n")}\n`);
};
