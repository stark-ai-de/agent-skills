const tokenize = function tokenize(value) {
  const expanded = String(value)
    .replaceAll(/(?<left>[a-z])(?<right>[A-Z])/gu, "$<left> $<right>")
    .replaceAll(/(?<left>[A-Za-z])(?<right>\d)/gu, "$<left> $<right>")
    .replaceAll(/(?<left>\d)(?<right>[A-Za-z])/gu, "$<left> $<right>");

  return (expanded.match(/[A-Za-z0-9]+/gu) || [])
    .map((token) => token.toLowerCase())
    .filter((token) => token.length >= 2);
};

export const queryTerms = function queryTerms(values) {
  return [...new Set(values.flatMap(tokenize))];
};

const SOUNDEX_CODES = "01230120022455012603010202";

const soundexDigit = function soundexDigit(letter) {
  const index = letter.codePointAt(0) - 97;

  if (index < 0 || index > 25) {
    return "";
  }

  const digit = SOUNDEX_CODES[index];

  return digit === "0" ? "" : digit;
};

const soundex = function soundex(value) {
  const letters = String(value)
    .toLowerCase()
    .replaceAll(/[^a-z]/gu, "");

  if (!letters) {
    return "";
  }

  let result = letters[0].toUpperCase();
  let previous = "";

  for (const letter of letters.slice(1)) {
    const digit = soundexDigit(letter);

    if (digit && digit !== previous) {
      result += digit;
    }

    if (digit) {
      previous = digit;
    }

    if (result.length === 4) {
      break;
    }
  }

  return result.padEnd(4, "0");
};

export const phoneticToken = function phoneticToken(value) {
  return soundex(value.replace(/\.*\d*$/u, ""));
};
