import { isString } from "./input-shape.mjs";
import path from "node:path";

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

export const object = function object(value, keys, required = keys) {
  requireThat(
    value &&
      Object(value) === value &&
      Object.prototype.toString.call(value) !== "[object Function]" &&
      !Array.isArray(value),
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
    isString(value) &&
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
