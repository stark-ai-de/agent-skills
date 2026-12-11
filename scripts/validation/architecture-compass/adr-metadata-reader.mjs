const checkPublicFieldCounts = function checkPublicFieldCounts(lines, { fields, rel, fail }) {
  for (const field of fields) {
    const count = lines.filter((line) => line.startsWith(`${field}: `)).length;

    if (count !== 1) {
      fail(`${rel}: expected exactly one "${field}:" field; found ${count}`);
    }
  }
};

const skipBlankLines = function skipBlankLines(lines, start) {
  let cursor = start;

  while (lines[cursor]?.trim() === "") {
    cursor += 1;
  }

  return cursor;
};

export const readPublicMetadata = function readPublicMetadata(lines, context) {
  const { fields, rel, fail } = context;
  const metadata = new Map();
  let cursor = 1;

  for (const field of fields) {
    cursor = skipBlankLines(lines, cursor);

    const prefix = `${field}: `;
    const line = lines[cursor] ?? "";

    if (!line.startsWith(prefix) || line.slice(prefix.length).trim() === "") {
      fail(`${rel}: expected non-empty "${field}:" metadata in the canonical field order`);
      continue;
    }

    metadata.set(field, line.slice(prefix.length));
    cursor += 1;
  }

  checkPublicFieldCounts(lines, context);

  cursor = skipBlankLines(lines, cursor);

  return { metadata, cursor };
};

export const readInternalMetadata = function readInternalMetadata(
  lines,
  { fields, navigationIndex, rel, fail },
) {
  const metadata = new Map();
  const metadataLines = lines.slice(1, Math.max(1, navigationIndex));

  for (const field of fields) {
    const prefix = `${field}: `;

    const values = metadataLines
      .filter((line) => line.startsWith(prefix))
      .map((line) => line.slice(prefix.length).trim());

    if (values.length !== 1 || !values[0]) {
      fail(
        `${rel}: expected exactly one non-empty "${field}:" metadata field; found ${values.length}`,
      );
    } else {
      metadata.set(field, values[0]);
    }
  }

  return metadata;
};
