import { parseYamlScalar, sourceLines } from "./gateway-yaml-scalars.mjs";

const mapKey = (content, value, blockedKeys) => {
  const match = /^(?<label>[^:]+):(?<rest>.*)$/u.exec(content);

  if (!match) {
    throw new Error(`Invalid YAML line: ${content}`);
  }

  const { label, rest } = match.groups;
  const key = label.trim();

  if (blockedKeys.has(key)) {
    throw new Error(`Unsupported config key: ${key}`);
  }

  if (Object.hasOwn(value, key)) {
    throw new Error(`Duplicate YAML config key: ${key}`);
  }

  return { key, rest: rest.trim() };
};

const mapValue = ({ rest, siblingIndent, index, parseChild }) => {
  if (rest) {
    return [parseYamlScalar(rest), index + 1];
  }

  if (siblingIndent === undefined) {
    return [{}, index + 1];
  }

  return parseChild(index + 1, siblingIndent);
};

const parseObject = ({ lines, start, indent, blockedKeys, parseChild }) => {
  const value = Object.create(null);
  let index = start;

  while (lines[index]?.indent === indent) {
    const { content } = lines[index];
    const { key, rest } = mapKey(content, value, blockedKeys);
    const nextIndent = lines[index + 1]?.indent;
    const siblingIndent = nextIndent > indent ? nextIndent : undefined;
    const [child, next] = mapValue({ rest, siblingIndent, index, parseChild });

    value[key] = child;
    index = next;
  }

  return [value, index];
};

const isArrayItem = (line, indent) => line?.indent === indent && line.content.startsWith("- ");

const readArrayItem = ({ lines, indent, parseChild }, index) => {
  const rest = lines[index].content.slice(2).trim();

  return rest
    ? [parseYamlScalar(rest), index + 1]
    : parseChild(index + 1, lines[index + 1]?.indent ?? indent + 2);
};

const parseArray = (options) => {
  const { lines, start, indent } = options;
  const value = [];
  let index = start;

  while (isArrayItem(lines[index], indent)) {
    const [child, next] = readArrayItem(options, index);

    value.push(child);
    index = next;
  }

  return [value, index];
};

const parseBlock = (lines, start, indent, blockedKeys) => {
  if (start >= lines.length) {
    return [{}, start];
  }

  const parseChild = (index, nextIndent) => parseBlock(lines, index, nextIndent, blockedKeys);
  const options = { lines, start, indent, parseChild, blockedKeys };

  return isArrayItem(lines[start], indent) ? parseArray(options) : parseObject(options);
};

export const parseYamlSubset = (text, blockedKeys) => {
  const lines = sourceLines(text);
  const [value] = parseBlock(lines, 0, lines[0]?.indent ?? 0, blockedKeys);

  return value;
};
