import os from "node:os";
import path from "node:path";

const MAX_DIAGNOSTIC_CHARS = 512;
export const MAX_COMMAND_OUTPUT_CHARS = 4 * 1024;

export const truncateDiagnostic = (value, limit = MAX_DIAGNOSTIC_CHARS) => {
  const text = [...String(value ?? "")]
    .map((character) => {
      const codePoint = character.codePointAt(0);

      return codePoint < 0x20 && ![0x09, 0x0a, 0x0d].includes(codePoint) ? "?" : character;
    })
    .join("");

  return text.length <= limit ? text : `${text.slice(0, Math.max(0, limit - 1))}…`;
};

export const commandOutput = (
  result,
  limit = MAX_COMMAND_OUTPUT_CHARS,
  { stdoutFirst = false } = {},
) => {
  const streams = stdoutFirst ? ["stdout", "stderr"] : ["stderr", "stdout"];

  const text = streams
    .map((stream) => result?.[stream]?.trim())
    .filter(Boolean)
    .join("\n");

  return truncateDiagnostic(text, limit);
};

export const safeDiagnostic = (value) => {
  const text = String(value ?? "");

  const redacted = text.replaceAll(
    /(?:[A-Za-z]:[\\/]|\\\\|\/)[^\s'"`]+/gu,
    (match, offset, source) => {
      if (source[offset - 1] && /[A-Za-z0-9_.-]/u.test(source[offset - 1])) {
        return match;
      }

      return /^(?:[A-Za-z]:[\\/]|\\\\)/u.test(match)
        ? "<windows-path>"
        : `<path>/${path.basename(match)}`;
    },
  );

  return truncateDiagnostic(redacted, MAX_COMMAND_OUTPUT_CHARS);
};

const redactPath = function redactPath(value) {
  if (!value) {
    return null;
  }

  const text = String(value);

  if (/^(?:[A-Za-z]:[\\/]|\\\\|\/[Mm][Nn][Tt]\/[A-Za-z]\/)/u.test(text)) {
    return "<windows-path>";
  }

  const normalized = text.replaceAll("\\", "/");
  const home = os.homedir().replaceAll("\\", "/");
  const cwd = process.cwd().replaceAll("\\", "/");

  const roots = [
    [home, "<home>"],
    [cwd, "<workspace>"],
  ];

  const match = roots.find(([root]) => normalized === root || normalized.startsWith(`${root}/`));

  if (match) {
    const [root, label] = match;

    return `${label}${normalized.slice(root.length) || "/"}`;
  }

  if (/^(?:\/tmp(?:\/|$)|\/run\/user\/)/u.test(normalized)) {
    return `<temp>/${path.basename(normalized)}`;
  }

  if (normalized.startsWith("/nix/store/")) {
    return `<nix-store>/${path.basename(normalized)}`;
  }

  return normalized.startsWith("/")
    ? `<absolute>/${path.basename(normalized)}`
    : truncateDiagnostic(text);
};

const redactCommand = function redactCommand(value) {
  if (!value) {
    return null;
  }

  const text = String(value);

  if (/^(?:[A-Za-z]:[\\/]|\\\\|\/[Mm][Nn][Tt]\/[A-Za-z]\/)/u.test(text)) {
    return "<windows-drawio>";
  }

  if (!text.includes("/") && !text.includes("\\")) {
    return truncateDiagnostic(text);
  }

  const base = path.basename(text);

  return /^[A-Za-z0-9._+-]+$/u.test(base) ? base : "<executable>";
};

const redactEndpoint = function redactEndpoint(value) {
  if (!value) {
    return null;
  }

  const text = String(value);

  if (/^[A-Za-z][A-Za-z\d+.-]*:\/\//u.test(text)) {
    return "<configured-endpoint>";
  }

  return redactPath(text);
};

const redactDistro = function redactDistro(value) {
  if (!value) {
    return null;
  }

  const text = String(value);

  return /^(?:nixos|ubuntu|debian|fedora|arch|opensuse|alpine)(?:[-._\d]*)$/iu.test(text)
    ? text
    : "<wsl-distro>";
};

const redactDiagnostic = function redactDiagnostic(value) {
  let text = String(value ?? "");
  text = text.replaceAll(/(?:[A-Za-z]:[\\/]|\\\\|\/)[^\s'"`]+/gu, (match, offset, source) => {
    if (source[offset - 1] === ">") {
      return match;
    }

    if (source[offset - 1] && /[A-Za-z0-9_.-]/u.test(source[offset - 1])) {
      return match;
    }

    return match.startsWith("/") ? redactPath(match) : "<path>";
  });

  return truncateDiagnostic(text);
};

export const capabilityRedaction = Object.freeze({
  redactPath,
  redactCommand,
  redactEndpoint,
  redactDistro,
  redactDiagnostic,
});
