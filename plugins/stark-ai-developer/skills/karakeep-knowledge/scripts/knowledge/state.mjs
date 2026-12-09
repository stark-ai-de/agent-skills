import * as fs from "node:fs/promises";
import { constants } from "node:fs";
import path from "node:path";
import os from "node:os";
import { createHash, randomUUID } from "node:crypto";

import {
  POLICY_FIELDS,
  REQUIRED_POLICY_FIELDS,
  validatePolicyConstraints,
} from "./policy-constraints.mjs";

export class KnowledgeError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "KnowledgeError";
    this.code = code;
  }
}

export const requireThat = function requireThat(ok, code, message) {
  if (!ok) {
    throw new KnowledgeError(code, message);
  }
};

export const hash = (value) =>
  createHash("sha256")
    .update(typeof value === "string" || Buffer.isBuffer(value) ? value : JSON.stringify(value))
    .digest("hex");

export const identity = (...parts) => hash(["karakeep-knowledge-v1", ...parts]);
export const now = () => new Date().toISOString();

export const object = function object(value, keys, required = keys) {
  requireThat(
    value && typeof value === "object" && !Array.isArray(value),
    "invalid_input",
    "Expected an object.",
  );
  requireThat(
    Object.keys(value).every((k) => keys.includes(k)) &&
      required.every((k) => Object.hasOwn(value, k)),
    "invalid_input",
    "Unknown or missing input field.",
  );

  return value;
};

export const string = function string(value) {
  requireThat(
    typeof value === "string" &&
      value.length > 0 &&
      ![...value].some((character) => character.codePointAt(0) < 32),
    "invalid_input",
    "Expected a nonempty single-line string.",
  );

  return value;
};

export const inside = function inside(root, file) {
  const rel = path.relative(path.resolve(root), path.resolve(file));
  requireThat(
    rel === "" || (!rel.startsWith(`..${path.sep}`) && rel !== ".." && !path.isAbsolute(rel)),
    "invalid_path",
    "Path is outside the authorized directory.",
  );

  return path.resolve(file);
};

export const noLinks = async function noLinks(file) {
  let current = path.parse(path.resolve(file)).root;

  for (const part of path.resolve(file).slice(current.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, part);

    try {
      const stats = await fs.lstat(current);

      requireThat(
        !stats.isSymbolicLink(),
        "invalid_path",
        "Symbolic links are not permitted in private paths.",
      );
    } catch (error) {
      if (error.code === "ENOENT") {
        return;
      }

      throw error;
    }
  }
};

export const readPrivate = async function readPrivate(file, max = 128 * 1024 * 1024) {
  await noLinks(file);

  const handle = await fs.open(file, constants.O_NOFOLLOW | constants.O_NONBLOCK);

  try {
    const stat = await handle.stat();
    // The lowest three octal digits contain the permission bits.
    requireThat(
      stat.isFile() &&
        stat.uid === process.getuid() &&
        stat.mode % 0o1000 === 0o600 &&
        stat.size <= max,
      "private_file",
      "Expected a bounded user-owned regular file with mode 0600.",
    );

    return new TextDecoder("utf-8", { fatal: true }).decode(await handle.readFile());
  } finally {
    await handle.close();
  }
};

export const readJson = async function readJson(file) {
  try {
    return JSON.parse(await readPrivate(file));
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new KnowledgeError("invalid_json", "Invalid private JSON document.");
    }

    throw error;
  }
};

export const privateDir = async function privateDir(dir) {
  await noLinks(dir);
  await fs.mkdir(dir, { recursive: true, mode: 0o700 });
  const stat = await fs.lstat(dir);
  // The lowest two octal digits contain the group and other permissions.
  requireThat(
    stat.isDirectory() && stat.uid === process.getuid() && stat.mode % 0o100 === 0,
    "private_directory",
    "State directories must be user-owned and private.",
  );
};

export const writeJson = async function writeJson(file, data) {
  await privateDir(path.dirname(file));
  await noLinks(file);
  const temp = `${file}.${randomUUID()}.tmp`;
  const handle = await fs.open(temp, "wx", 0o600);

  try {
    await handle.writeFile(`${JSON.stringify(data, null, 2)}\n`);
    await handle.sync();
  } finally {
    await handle.close();
  }

  await fs.rename(temp, file);
  const dir = await fs.open(path.dirname(file), "r");

  try {
    await dir.sync();
  } finally {
    await dir.close();
  }
};

export const defaultConfig = function defaultConfig() {
  return path.join(
    process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"),
    "karakeep",
    "knowledge",
    "config.json",
  );
};

export const loadPolicy = async function loadPolicy(file) {
  const p = object(await readJson(file), POLICY_FIELDS, REQUIRED_POLICY_FIELDS);

  validatePolicyConstraints(p, { object, requireThat, string });

  if (p.codeRecords) {
    const { validateCodeGrant } = await import("./code-records.mjs");
    validateCodeGrant(p);
  }

  await noLinks(p.stateRoot);

  return { policy: p, digest: hash(p), file: path.resolve(file) };
};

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
