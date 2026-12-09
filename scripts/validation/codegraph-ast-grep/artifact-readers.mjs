import fs from "node:fs";
import path from "node:path";
import { TextDecoder } from "node:util";

const decode = (bytes) => new TextDecoder("utf-8", { fatal: true }).decode(bytes);

const hasSymlinkComponent = (root, file) => {
  const relative = path.relative(root, file);
  let current = root;

  for (const component of relative.split(path.sep).filter(Boolean)) {
    current = path.join(current, component);

    if (fs.existsSync(current) && fs.lstatSync(current).isSymbolicLink()) {
      return true;
    }
  }

  return false;
};

const fileProblem = (root, file) => {
  if (!fs.existsSync(file)) {
    return "missing required file";
  }

  if (hasSymlinkComponent(root, file)) {
    return "symlinked path components are not permitted";
  }

  if (!fs.lstatSync(file).isFile()) {
    return "expected a regular file, not a directory or symlink";
  }

  return null;
};

const parseJson = (relativePath, text, errors) => {
  try {
    return JSON.parse(text);
  } catch (error) {
    errors.push(`${relativePath}: invalid JSON (${error.message})`);

    return null;
  }
};

export const createArtifactReaders = (root, errors) => {
  const requireFile = (relativePath) => {
    const file = path.join(root, relativePath);
    const problem = fileProblem(root, file);

    if (problem) {
      errors.push(`${relativePath}: ${problem}`);

      return "";
    }

    const bytes = fs.readFileSync(file);

    try {
      return decode(bytes);
    } catch {
      errors.push(`${relativePath}: must be valid UTF-8`);

      return "";
    }
  };

  const readUtf8Artifact = (relativePath) => {
    const errorCount = errors.length;
    requireFile(relativePath);

    if (errorCount !== errors.length) {
      return { bytes: Buffer.alloc(0), text: "" };
    }

    const bytes = fs.readFileSync(path.join(root, relativePath));

    try {
      return { bytes, text: decode(bytes) };
    } catch {
      errors.push(`${relativePath}: artifact is not valid UTF-8`);

      return { bytes, text: "" };
    }
  };

  return {
    requireFile,
    requireJson(relativePath) {
      const text = requireFile(relativePath);

      return text ? parseJson(relativePath, text, errors) : null;
    },
    readUtf8Artifact,
    readJsonArtifact(relativePath) {
      const artifact = readUtf8Artifact(relativePath);

      return { ...artifact, value: parseJson(relativePath, artifact.text, errors) };
    },
  };
};
