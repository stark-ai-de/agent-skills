import fs from "node:fs";

export const removePrivateFixture = (directory) => {
  if (fs.existsSync(directory)) {
    fs.chmodSync(directory, 0o700);
    fs.rmSync(directory, { force: true, recursive: true });
  }
};

export const restoreEnvironment = (previous) => {
  for (const [name, value] of previous) {
    if (value === undefined) {
      Reflect.deleteProperty(process.env, name);
    } else {
      process.env[name] = value;
    }
  }
};

export const restoreSwappedDirectory = (swapped, parked, destination) => {
  if (swapped) {
    fs.unlinkSync(destination);
    fs.renameSync(parked, destination);
  }
};

export const terminateFixtureWriter = (writer) => {
  if (writer.exitCode === null && writer.signalCode === null) {
    writer.kill("SIGKILL");
  }
};
