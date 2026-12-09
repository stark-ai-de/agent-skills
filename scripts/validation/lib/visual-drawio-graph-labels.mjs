const decodeLabelParts = function decodeLabelParts(parts, errorMessage) {
  try {
    return parts.map((part) => decodeURIComponent(part));
  } catch (error) {
    throw new Error(errorMessage, { cause: error });
  }
};

const hasControlCharacters = function hasControlCharacters(value) {
  return [...value].some((char) => {
    const codePoint = char.codePointAt(0);

    return codePoint <= 31 || (codePoint >= 127 && codePoint <= 159);
  });
};

const parseLabel = function parseLabel(mapping, labelName) {
  if (mapping.length > 1024) {
    throw new Error(`drawio_graph has an oversized ${labelName} label mapping`);
  }

  const errorMessage = `drawio_graph has invalid ${labelName} label mapping ${JSON.stringify(mapping)}`;
  const parts = mapping.split(":");
  const encodedComponent = /^(?:[A-Za-z0-9_.~-]|%[0-9A-Fa-f]{2})+$/u;

  if (parts.length !== 2 || parts.some((part) => !encodedComponent.test(part))) {
    throw new Error(errorMessage);
  }

  const [cellId, label] = decodeLabelParts(parts, errorMessage);

  if (
    !/^[A-Za-z0-9_.:-]{1,128}$/u.test(cellId) ||
    !label ||
    [...label].length > 512 ||
    hasControlCharacters(label)
  ) {
    throw new Error(errorMessage);
  }

  return [cellId, label];
};

export const parseLabelMappings = function parseLabelMappings(options, optionName, labelName) {
  const rawMappings = options.has(optionName) ? options.get(optionName).split(",") : [];

  if (rawMappings.length > 128) {
    throw new Error(`drawio_graph ${optionName} exceeds 128 entries`);
  }

  return rawMappings.map((mapping) => parseLabel(mapping, labelName));
};
