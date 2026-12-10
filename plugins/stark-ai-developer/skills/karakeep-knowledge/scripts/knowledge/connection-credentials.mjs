import { readPrivate } from "./state.mjs";
import { requireThat, KnowledgeError } from "./knowledge-input.mjs";
import { isString } from "./input-shape.mjs";

export const origin = function origin(value) {
  let u;

  try {
    u = new URL(value);
  } catch {
    throw new KnowledgeError("connection", "Invalid service origin.");
  }

  requireThat(
    ["http:", "https:"].includes(u.protocol) &&
      ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname) &&
      ["username", "password", "search", "hash"].every((part) => !u[part]) &&
      u.pathname === "/" &&
      !/\s/u.test(value),
    "connection",
    "Use the configured loopback HTTP(S) origin.",
  );

  return u.origin;
};

const appendLiteralCharacter = (raw, i, state) => {
  const c = raw[i];
  const { quote } = state;

  if (c === quote) {
    state.quote = null;

    return i;
  }

  if (!quote && ['"', "'"].includes(c)) {
    state.quote = c;

    return i;
  }

  if (c === "\\" && quote !== "'") {
    requireThat(i + 1 < raw.length, "credentials", "Invalid credential quoting.");

    if (quote !== '"' || ['"', "\\"].includes(raw[i + 1])) {
      state.result += raw[i + 1];

      return i + 1;
    }
  }

  state.result += c;

  return i;
};

export const literal = function literal(raw) {
  const state = { quote: null, result: "" };
  let ended = false;
  let token = false;

  for (let i = 0; i < raw.length; i += 1) {
    const c = raw[i];

    if (!state.quote && c === "#") {
      break;
    }

    if (!state.quote && /\s/u.test(c)) {
      ended = token;

      continue;
    }

    requireThat(!ended, "credentials", "Expected one literal credential value.");
    token = true;
    i = appendLiteralCharacter(raw, i, state);
  }

  const { quote, result } = state;
  requireThat(
    !quote && result && ![...result].some((character) => character.codePointAt(0) < 32),
    "credentials",
    "Invalid credential value.",
  );

  return result;
};

export const credentials = async function credentials(connection) {
  let address;
  let key;

  if (connection.credentialFile) {
    const values = {};

    const credentialText = await readPrivate(connection.credentialFile, 16_384);

    for (const line of credentialText.split(/\r?\n/u)) {
      if (/^\s*(?:#|$)/u.test(line)) {
        continue;
      }

      const offset = line.indexOf("=");
      const name = line.slice(0, offset);

      requireThat(
        offset > 0 &&
          ["KARAKEEP_API_ADDR", "KARAKEEP_API_KEY"].includes(name) &&
          !Object.hasOwn(values, name),
        "credentials",
        "Expected exactly two literal credential assignments.",
      );
      values[name] = literal(line.slice(offset + 1));
    }

    requireThat(
      Object.keys(values).length === 2,
      "credentials",
      "Both credential references are required.",
    );
    address = values.KARAKEEP_API_ADDR;
    key = values.KARAKEEP_API_KEY;
  } else {
    address = process.env[connection.credentialEnv.address];
    key = process.env[connection.credentialEnv.key];
  }

  requireThat(
    isString(key) &&
      key.length > 0 &&
      ![...key].some((character) => character.codePointAt(0) <= 32),
    "credentials",
    "Missing or invalid private API key.",
  );
  requireThat(
    origin(address) === origin(connection.address),
    "connection",
    "Credential origin differs from the policy.",
  );

  return { address: origin(address), key };
};
