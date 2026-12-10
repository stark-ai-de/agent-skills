import path from "node:path";

export const fixedThemeSvg = (theme, body = '<rect width="2" height="2" fill="red"/>') =>
  `<svg xmlns="http://www.w3.org/2000/svg" style="color-scheme: ${theme};" width="2px" height="2px" viewBox="0 0 2 2">${body}</svg>`;

export const embeddedSvgUri = (svg) => `data:image/svg+xml,${encodeURIComponent(svg)}`;

export const nestedSvgDocument = (body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 2">${body}</svg>`;

export const virtualStagingIdentity = function virtualStagingIdentity(stagingDir, firstInode) {
  return {
    handle: firstInode,
    descriptorPath: `/proc/self/fd/${firstInode}`,
    lexicalPath: path.resolve(stagingDir),
    directoryName: path.basename(stagingDir),
    dev: 1,
    ino: firstInode,
  };
};

const virtualFileStat = function virtualFileStat(entry) {
  return {
    ...entry,
    dev: entry.dev ?? 1,
    ino: entry.ino ?? entry.inode,
    size: entry.size ?? Buffer.byteLength(entry.content),
    mtimeMs: entry.mtimeMs ?? 1,
    ctimeMs: entry.ctimeMs ?? 1,
    isDirectory: () => false,
    isFile: () => entry.type !== "symlink",
    isSymbolicLink: () => entry.type === "symlink",
  };
};

const virtualStat = function virtualStat(files, directoriesByHandle, file) {
  const entry = files.get(file);
  const directoryIdentity = directoriesByHandle.get(file);

  if (!entry && directoryIdentity) {
    return {
      dev: directoryIdentity.dev,
      ino: directoryIdentity.ino,
      isDirectory: () => true,
      isFile: () => false,
      isSymbolicLink: () => false,
    };
  }

  if (!entry) {
    const error = new Error("missing file");
    error.code = "ENOENT";
    throw error;
  }

  return virtualFileStat(entry);
};

export const virtualFileInspection = function virtualFileInspection(files, ...directoryIdentities) {
  const directoriesByHandle = new Map(
    directoryIdentities.filter(Boolean).map((identity) => [identity.handle, identity]),
  );

  const stat = (file) => virtualStat(files, directoriesByHandle, file);

  return {
    lstatSync: stat,
    fstatSync: stat,
    openSync(file) {
      stat(file);

      return file;
    },
    closeSync() {
      // The fixture uses path strings as handles.
    },
    readSync(...args) {
      const [handle, buffer, offset, length, position] = args;
      const source = Buffer.from(files.get(handle)?.content || "");

      if (position >= source.length) {
        return 0;
      }

      const bytesRead = Math.min(length, source.length - position);
      source.copy(buffer, offset, position, position + bytesRead);

      return bytesRead;
    },
  };
};
