import { walkFiles } from "../../lib/source-walk.mjs";
import fs from "node:fs";
import path from "node:path";
import { TextDecoder } from "node:util";

const strictUtf8Decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

const readUtf8File = (file, label, fail) => {
  try {
    return strictUtf8Decoder.decode(fs.readFileSync(file));
  } catch {
    fail(`${label}: must be valid UTF-8`);

    return "";
  }
};

const includeMarkdown = (name) => name.endsWith(".md");

export const createPayloadFileReaders = (root, fail) => {
  const relative = (file) => path.relative(root, file).split(path.sep).join("/");

  const readRegularFile = (file) => {
    const label = relative(file);

    if (!fs.existsSync(file)) {
      fail(`${label}: missing required file`);

      return "";
    }

    const stat = fs.lstatSync(file);

    if (!stat.isFile() || stat.isSymbolicLink()) {
      fail(`${label}: expected a regular, non-symlink file`);

      return "";
    }

    return readUtf8File(file, label, fail);
  };

  const rejectSymlink = (file) => {
    fail(`${relative(file)}: symlinks are not permitted in the Architecture Compass payload`);
  };

  return {
    relative,
    readRegularFile,
    markdownFiles: (dir) =>
      walkFiles(dir, includeMarkdown, { onSymlink: rejectSymlink }).toSorted(),
    regularFiles: (dir) => walkFiles(dir).toSorted(),
  };
};
