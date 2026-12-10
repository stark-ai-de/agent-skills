export const variants = ["short", "long", "guide"];
export const variantLabels = { short: "Short", long: "Long", guide: "Guide" };

const verifyTextLayout = function verifyTextLayout(text, addError) {
  if (!text.endsWith("\n")) {
    addError("file must end with a newline");
  }

  if (/[ \t]+$/mu.test(text)) {
    addError("trailing whitespace is not allowed");
  }

  if (/(?:^|\n)(?:- )?<[^>\n]+>/mu.test(text)) {
    addError("unresolved body placeholder");
  }
};

export const readAdrHeading = function readAdrHeading(text, lines, addError) {
  verifyTextLayout(text, addError);

  const [first, second] = lines;
  const heading = /^# ADR-(?<id>\d{4}): (?<title>.+)$/u.exec(first);

  if (!heading) {
    addError('first line must be "# ADR-NNNN: Title"');
  }

  if ((text.match(/^# /gmu) ?? []).length !== 1) {
    addError("must contain exactly one H1");
  }

  if (second !== "") {
    addError("expected one blank line after the H1");
  }

  return heading?.groups;
};

export const readAdrMetadata = function readAdrMetadata(lines, fields, addError) {
  const metadata = {};

  for (const [index, field] of fields.entries()) {
    const line = lines[index + 2] ?? "";
    const match = new RegExp(`^${field}: (?<value>.+)$`, "u").exec(line);

    if (!match) {
      addError(`metadata field ${field} is missing or out of order`);
      continue;
    }

    metadata[field] = match.groups.value;
  }

  return metadata;
};
