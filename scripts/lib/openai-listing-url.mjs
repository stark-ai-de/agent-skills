import { isIP } from "node:net";

const isPrivateIpv4 = (host) => {
  const [first, second] = host.split(".").map(Number);
  const localOrReserved = first === 0 || first === 10 || first === 127 || first >= 224;

  const ranges = [
    [100, 64, 127],
    [169, 254, 254],
    [172, 16, 31],
    [192, 168, 168],
    [198, 18, 19],
  ];

  return (
    localOrReserved ||
    ranges.some(([prefix, min, max]) => first === prefix && second >= min && second <= max)
  );
};

const isPrivateIpv6 = (host) =>
  host === "::" ||
  host === "::1" ||
  ["fc", "fd", "fe8", "fe9", "fea", "feb"].some((prefix) => host.startsWith(prefix));

const isPrivateAddress = function isPrivateAddress(hostname) {
  const host = hostname.replaceAll(/^\[|\]$/gu, "").toLowerCase();
  const version = isIP(host);

  if (version === 4) {
    return isPrivateIpv4(host);
  }

  if (version === 6) {
    return isPrivateIpv6(host);
  }

  return (
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".intranet") ||
    host.endsWith(".home.arpa")
  );
};

export const isPublicDnsHostname = function isPublicDnsHostname(hostname) {
  const host = hostname.replaceAll(/^\[|\]$/gu, "").toLowerCase();

  const reserved =
    /(?:^|\.)(?:localhost|local|internal|invalid|test|example)$/u.test(host) ||
    /(?:^|\.)example\.(?:com|org|net)$/u.test(host);

  return host.includes(".") && !host.endsWith(".") && !isIP(host) && !reserved;
};

export const validateUrl = function validateUrl(value, label, errors) {
  let parsed;

  try {
    parsed = new URL(value);
  } catch {
    errors.push(`${label} must be a valid HTTPS URL`);

    return;
  }

  const forbiddenParts = [parsed.username, parsed.password, parsed.search, parsed.hash];

  if (
    parsed.protocol !== "https:" ||
    forbiddenParts.some(Boolean) ||
    !parsed.hostname ||
    isPrivateAddress(parsed.hostname)
  ) {
    errors.push(`${label} must be a public HTTPS URL without credentials, query, or fragment`);
  }
};
