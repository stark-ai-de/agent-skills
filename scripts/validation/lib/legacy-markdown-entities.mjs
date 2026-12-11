const commonMarkNamedReferences = new Map([
  ["Tab", "\t"],
  ["NewLine", "\n"],
  ["excl", "!"],
  ["quot", '"'],
  ["num", "#"],
  ["dollar", "$"],
  ["percnt", "%"],
  ["amp", "&"],
  ["apos", "'"],
  ["lpar", "("],
  ["rpar", ")"],
  ["ast", "*"],
  ["plus", "+"],
  ["comma", ","],
  ["period", "."],
  ["sol", "/"],
  ["colon", ":"],
  ["semi", ";"],
  ["lt", "<"],
  ["equals", "="],
  ["gt", ">"],
  ["quest", "?"],
  ["commat", "@"],
  ["lsqb", "["],
  ["bsol", "\\"],
  ["rsqb", "]"],
  ["Hat", "^"],
  ["lowbar", "_"],
  ["grave", "`"],
  ["lcub", "{"],
  ["verbar", "|"],
  ["rcub", "}"],
  ["nbsp", "\u00A0"],
  ["NonBreakingSpace", "\u00A0"],
  ["ensp", "\u2002"],
  ["emsp", "\u2003"],
  ["thinsp", "\u2009"],
  ["hairsp", "\u200A"],
  ["AMP", "&"],
  ["LT", "<"],
  ["GT", ">"],
  ["QUOT", '"'],
]);

const compatibilityLetter = /^(?<letter>[A-Za-z])(?:scr|fr|opf)$/u;

const decodeName = (name, reference) => {
  const match = compatibilityLetter.exec(name);

  return commonMarkNamedReferences.get(name) ?? match?.groups.letter ?? reference;
};

const decodeCodePoint = (hexadecimal, decimal) => {
  const codePoint = hexadecimal ? Number.parseInt(hexadecimal, 16) : Number(decimal);

  if (
    !Number.isInteger(codePoint) ||
    codePoint === 0 ||
    codePoint > 0x10_ff_ff ||
    (codePoint >= 0xd8_00 && codePoint <= 0xdf_ff)
  ) {
    return "\uFFFD";
  }

  return String.fromCodePoint(codePoint);
};

export const decodeCommonMarkCharacterReferences = (value) =>
  String(value).replaceAll(
    /&(?:#(?:[xX](?<hexadecimal>[0-9A-Fa-f]{1,6})|(?<decimal>[0-9]{1,7}))|(?<named>[A-Za-z][A-Za-z0-9]{1,31}));/gu,
    (reference, hexadecimal, decimal, named) =>
      named ? decodeName(named, reference) : decodeCodePoint(hexadecimal, decimal),
  );

export const unrecognizedNamedReferences = (value) => {
  const unknown = new Set();

  for (const { groups } of String(value).matchAll(/&(?<name>[A-Za-z][A-Za-z0-9]{1,31});/gu)) {
    const { name } = groups;

    if (!commonMarkNamedReferences.has(name) && !compatibilityLetter.test(name)) {
      unknown.add(name);
    }
  }

  return [...unknown];
};
