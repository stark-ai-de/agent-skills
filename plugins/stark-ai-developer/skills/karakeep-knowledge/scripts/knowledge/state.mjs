import * as fs from "node:fs/promises";
import { constants } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { KnowledgeError, requireThat } from "./knowledge-input.mjs";

export const noLinks = async function noLinks(file) {
  const resolved = path.resolve(file);
  const { root } = path.parse(resolved);
  const parts = resolved.slice(root.length).split(path.sep).filter(Boolean);

  const inspect = async (parent, index) => {
    if (index === parts.length) {
      return;
    }

    const current = path.join(parent, parts[index]);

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

    return inspect(current, index + 1);
  };

  return await inspect(root, 0);
};

export const readPrivate = async function readPrivate(file, max = 128 * 1024 * 1024) {
  await noLinks(file);

  const handle = await fs.open(file, constants.O_NOFOLLOW + constants.O_NONBLOCK);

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
