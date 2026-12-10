import fs from "node:fs";

const testCheckpointName = process.env.AGENT_MEMORY_CURATOR_TEST_CHECKPOINT;
let testCheckpointOccurrences = 0;

export const fail = function fail(message, code = 2) {
  fs.writeSync(2, `Error: ${message}\n`);
  process.exit(code);
};

export const output = function output(message) {
  fs.writeSync(1, `${message}\n`);
};

const checkpointOccurrence = function checkpointOccurrence() {
  const configured = process.env.AGENT_MEMORY_CURATOR_TEST_CHECKPOINT_OCCURRENCE ?? "1";
  const decimal = /^\s*(?<prefix>[+-]?[0-9]+)/u.exec(configured);
  const occurrence = Number(decimal?.groups.prefix);

  if (!Number.isSafeInteger(occurrence) || occurrence < 1) {
    throw new Error("test checkpoint occurrence must be a positive integer");
  }

  return occurrence;
};

export const testCheckpoint = function testCheckpoint(name) {
  if (testCheckpointName !== name) {
    return;
  }

  if (process.env.NODE_ENV !== "test") {
    throw new Error("test checkpoints require NODE_ENV=test");
  }

  testCheckpointOccurrences += 1;

  const requestedOccurrence = checkpointOccurrence();

  if (testCheckpointOccurrences !== requestedOccurrence) {
    return;
  }

  fs.writeSync(2, `TEST_CHECKPOINT:${name}\n`);
  const resume = Buffer.alloc(1);

  if (fs.readSync(0, resume, 0, 1, null) !== 1 || resume[0] !== 0x63) {
    throw new Error(`test checkpoint did not receive continue byte: ${name}`);
  }
};
