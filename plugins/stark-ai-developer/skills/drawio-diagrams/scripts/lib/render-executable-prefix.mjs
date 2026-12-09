import fs from "node:fs";
import { isWindowsPath, WINDOWS_EXECUTABLE_RE } from "./drawio-command-paths.mjs";
import { truncateDiagnostic } from "./render-command-diagnostics.mjs";

const MAX_EXECUTABLE_PREFIX_BYTES = 64 * 1024;

const WINDOWS_WRAPPER_MARKERS = [
  { pattern: /\b[Ww][Ss][Ll][Pp][Aa][Tt][Hh](?:\.[Ee][Xx][Ee])?\b/u, label: "wslpath" },
  { pattern: /\b[Cc][Mm][Dd](?:\.[Ee][Xx][Ee])?\b/u, label: "cmd.exe" },
  {
    pattern:
      /\b(?:[Pp][Oo][Ww][Ee][Rr][Ss][Hh][Ee][Ll][Ll]|[Pp][Ww][Ss][Hh])(?:\.[Ee][Xx][Ee])?\b/u,
    label: "PowerShell",
  },
  { pattern: /(?:^|[\\/])[Mm][Nn][Tt][\\/]?[A-Za-z][\\/]/u, label: "/mnt/<drive>" },
  { pattern: /\.[Ee][Xx][Ee](?:$|[\\s"'\\/])/u, label: ".exe" },
];

export const readFilePrefix = function readFilePrefix(file, limit = MAX_EXECUTABLE_PREFIX_BYTES) {
  let handle;

  try {
    handle = fs.openSync(file, fs.constants.O_RDONLY + (fs.constants.O_NOFOLLOW || 0));
    const buffer = Buffer.allocUnsafe(limit);
    let offset = 0;

    while (offset < buffer.length) {
      const count = fs.readSync(handle, buffer, offset, buffer.length - offset, offset);

      if (!count) {
        break;
      }

      offset += count;
    }

    return buffer.subarray(0, offset);
  } catch {
    return Buffer.alloc(0);
  } finally {
    if (Number.isInteger(handle)) {
      fs.closeSync(handle);
    }
  }
};

export const markerLabels = function markerLabels(source) {
  return WINDOWS_WRAPPER_MARKERS.flatMap(({ pattern, label }) =>
    pattern.test(source) ? [label] : [],
  );
};

export const shellWrapperTarget = function shellWrapperTarget(source) {
  const match = source.match(
    /\b[Ee][Xx][Ee][Cc]\s+(?:['"](?<quoted>[^'"]+)['"]|(?<bare>[^\s;&|]+))/u,
  );

  const target = match?.groups.quoted || match?.groups.bare;

  return !target || target.startsWith("$") ? null : target;
};

const prefixFileKind = function prefixFileKind(prefix, lowerShebang, lexical, shell) {
  if (shell) {
    return "unknown";
  }

  if (/\b(?:node|deno|bun|python(?:\d+(?:\.\d+)*)?)\b/u.test(lowerShebang)) {
    return "script";
  }

  if (prefix.subarray(0, 4).equals(Buffer.from([0x7f, 0x45, 0x4c, 0x46]))) {
    return "elf";
  }

  return WINDOWS_EXECUTABLE_RE.test(lexical) ? "windows-executable" : "binary-or-script";
};

export const inspectExecutablePrefix = function inspectExecutablePrefix(lexical, chain) {
  const prefix = readFilePrefix(lexical);
  const text = prefix.toString("utf-8");
  const [firstLine] = text.split(/\r?\n/u, 1);
  const shebang = firstLine.startsWith("#!") ? truncateDiagnostic(firstLine.slice(2).trim()) : null;

  const markers = new Set([
    ...markerLabels(`${lexical}\n${chain.map((entry) => entry.path).join("\n")}`),
    ...markerLabels(text),
  ]);

  const wrapperReasons = [...markers].map((label) => `Windows bridge marker: ${label}`);

  if (WINDOWS_EXECUTABLE_RE.test(lexical) || isWindowsPath(lexical)) {
    wrapperReasons.push("Windows executable/path");
  }

  const lowerShebang = (shebang || "").toLowerCase();

  const shell = /(?:^|[\s/])(?:ba|z|k|c)?sh(?:\s|$)|(?:^|[\s/])dash(?:\s|$)|fish(?:\s|$)/u.test(
    lowerShebang,
  );

  if (shell) {
    wrapperReasons.push("shell wrapper");
  }

  return {
    shebang,
    fileKind: prefixFileKind(prefix, lowerShebang, lexical, shell),
    wrapperReasons,
    wrapperTarget: shell ? shellWrapperTarget(text) : null,
  };
};
