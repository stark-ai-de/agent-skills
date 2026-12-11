import fs from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";

const resolvePackage = (name, parent) => {
  const require = createRequire(path.join(parent, "package.json"));

  try {
    return path.dirname(require.resolve(`${name}/package.json`));
  } catch {
    return path.dirname(require.resolve(name));
  }
};

const readPackage = async (name, directory) => {
  try {
    const pkg = JSON.parse(await fs.readFile(path.join(directory, "package.json"), "utf-8"));

    return pkg.name === name ? pkg : null;
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }

    return null;
  }
};

const appendNotice = async (directory, file, id, notices) => {
  const filename = path.join(directory, file);
  const info = await fs.stat(filename);

  if (info.isFile()) {
    const text = await fs.readFile(filename, "utf-8");

    notices.push(`=== ${id} / ${file} ===\n${text}`);
  }
};

const visitSequentially = async (items, visit) => {
  let pending = Promise.resolve();

  for (const item of items) {
    pending = pending.then(() => visit(item));
  }

  await pending;
};

const recordPackage = async (pkg, directory, state, visit) => {
  const id = `${pkg.name}@${pkg.version}`;

  if (state.dependencies.has(id)) {
    return;
  }

  const entries = await fs.readdir(directory);

  const files = entries
    .filter((file) => /^(?:licen[sc]e|copying|notice)(?:[.-]|$)/iu.test(file))
    .toSorted();

  if (!files.length) {
    throw new Error(`Missing license file for ${id}`);
  }

  state.dependencies.set(id, {
    name: pkg.name,
    version: pkg.version,
    license: pkg.license,
    integrity: state.lock.packages[id]?.resolution?.integrity,
  });

  await visitSequentially(files, (file) => appendNotice(directory, file, id, state.notices));
  await visitSequentially(Object.keys(pkg.dependencies ?? {}).toSorted(), (child) =>
    visit(child, directory),
  );
};

export const collectNotices = async (roots, root, lock) => {
  const state = { dependencies: new Map(), notices: [], lock };

  const visit = async (name, parent) => {
    const locate = async (directory) => {
      const pkg = await readPackage(name, directory);

      if (pkg) {
        try {
          await recordPackage(pkg, directory, state, visit);

          return;
        } catch (error) {
          if (error.code !== "ENOENT") {
            throw error;
          }
        }
      }

      const next = path.dirname(directory);

      if (next === directory) {
        throw new Error(`Cannot resolve package ${name}`);
      }

      await locate(next);
    };

    await locate(resolvePackage(name, parent));
  };

  await visitSequentially(roots, (name) => visit(name, root));

  return { dependencies: state.dependencies, notices: state.notices };
};
