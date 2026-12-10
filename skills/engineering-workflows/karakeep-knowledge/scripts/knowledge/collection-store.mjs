import * as fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { randomUUID } from "node:crypto";
import { KnowledgeError, requireThat } from "./knowledge-input.mjs";
import { identity, now } from "./content-identity.mjs";
import { privateDir, readJson, writeJson } from "./state.mjs";

export const locations = function locations(p) {
  const root = path.join(
    p.stateRoot,
    "collections",
    identity(p.connection.address, p.connection.accountId),
  );

  return {
    root,
    store: path.join(root, "store.json"),
    operations: path.join(root, "operations"),
    lock: path.join(root, "writer.lock"),
  };
};

export const loadStore = async function loadStore(p) {
  try {
    const s = await readJson(locations(p).store);
    requireThat(
      s.schemaVersion === 1 && s.entries && s.checkpoints,
      "state",
      "Unsupported receipt store.",
    );

    return s;
  } catch (error) {
    if (error.code === "ENOENT") {
      return { schemaVersion: 1, entries: {}, checkpoints: {} };
    }

    throw error;
  }
};

const recoverStaleLock = async (loc) => {
  const owner = await readJson(path.join(loc.lock, "owner.json"));
  requireThat(
    owner.host === os.hostname() && Number.isSafeInteger(owner.pid),
    "locked",
    "Cannot verify the previous lock owner.",
  );
  let dead = false;

  try {
    process.kill(owner.pid, 0);
  } catch (probeError) {
    dead = probeError.code === "ESRCH";
  }

  requireThat(dead, "locked", "Previous writer is still running or cannot be verified.");
  await fs.unlink(path.join(loc.lock, "owner.json"));
  await fs.rmdir(loc.lock);
};

export const lock = async function lock(p, recover = false) {
  requireThat(
    os.hostname() === p.writerHost,
    "writer_host",
    "Apply is restricted to the designated writing host.",
  );
  const loc = locations(p);
  await privateDir(loc.root);
  const token = randomUUID();

  try {
    await fs.mkdir(loc.lock, { mode: 0o700 });
  } catch (error) {
    if (error.code !== "EEXIST") {
      throw error;
    }

    if (!recover) {
      throw new KnowledgeError(
        "locked",
        "Another writer or an unrecovered operation holds the collection lock.",
      );
    }

    await recoverStaleLock(loc);

    return lock(p, false);
  }

  await writeJson(path.join(loc.lock, "owner.json"), {
    token,
    pid: process.pid,
    host: os.hostname(),
    createdAt: now(),
  });

  return async () => {
    const owner = await readJson(path.join(loc.lock, "owner.json"));
    requireThat(owner.token === token, "locked", "Lock ownership changed.");
    await fs.unlink(path.join(loc.lock, "owner.json"));
    await fs.rmdir(loc.lock);
  };
};
