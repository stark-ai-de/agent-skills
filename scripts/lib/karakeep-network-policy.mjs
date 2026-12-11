const ownerPattern =
  /^(?:canonical|portable)\/karakeep-knowledge\/scripts\/knowledge\/(?<file>karakeep|connection-credentials|bookmark-memberships|bookmark-reads)\.mjs$/u;

const originGuards = [
  '["http:", "https:"].includes(u.protocol)',
  '["localhost", "127.0.0.1", "[::1]"].includes(u.hostname)',
  '["username", "password", "search", "hash"].every((part) => !u[part])',
  'u.pathname === "/"',
];

const transportGuards = [
  'import { credentials, origin } from "./connection-credentials.mjs"',
  "this.address = origin(auth.address)",
  'route.startsWith("/api/v1/") && !route.includes("..")',
  'redirect: "manual"',
  "const requestOptions = (key, { method, body, signal }) => ({",
  "requestOptions(this.key, { method, body, signal: abort.signal })",
];

// These are the four existing API operations moved out of the transport class.
// Match their complete route/method shape, rather than permitting arbitrary calls.
const membershipCalls = [
  /\bapi\.request\(`\/api\/v1\/lists\/\$\{remoteId\(id\)\}`\)/u,
  /\bapi\.request\(`\/api\/v1\/bookmarks\/\$\{remoteId\(id\)\}\/lists`\)/u,
  /await beforeWrite\(\);\s*await api\.request\(`\/api\/v1\/lists\/\$\{remoteId\(list\)\}\/bookmarks\/\$\{remoteId\(id\)\}`, \{\s*method: "PUT",\s*\}\)/u,
  /await beforeWrite\(\);\s*await api\.request\(`\/api\/v1\/bookmarks\/\$\{remoteId\(id\)\}\/tags`, \{\s*method: "POST",\s*body: \{ tags: missing\.map\(\(tagName\) => \(\{ tagName \}\)\) \},\s*\}\)/u,
];

const readCalls = [
  /\bapi\.request\(\s*`\/api\/v1\/bookmarks\?limit=100&includeContent=false\$\{cursorQuery\(cursor\)\}`,\s*\)/u,
  /\bapi\.request\(route \+ cursorQuery\(cursor\)\)/u,
];

const readGuards = [
  'import { remoteId } from "./karakeep.mjs"',
  `const route = \`/api/v1/bookmarks/\${remoteId(id)}/content?format=markdown&maxChars=50000\``,
  `const cursorQuery = (cursor) => (cursor ? \`&cursor=\${encodeURIComponent(cursor)}\` : "")`,
];

const membershipGuards = [
  'import { remoteId } from "./karakeep.mjs"',
  'operations.includes("membership")',
  'operations.includes("tag")',
  "await beforeWrite();",
];

const retainsGuards = (text, guards) => guards.every((guard) => text.includes(guard));

const maskOperations = (text, { guards, calls }) => {
  if (!retainsGuards(text, guards)) {
    return text;
  }

  let source = text;

  for (const call of calls) {
    source = source.replace(call, "reviewedClientOperation()");
  }

  return source;
};

const maskTransport = (text) =>
  text
    .replace(
      /\basync request\(route, \{ method = "GET", body \} = \{\}\)/u,
      'async reviewedRequest(route, { method = "GET", body } = {})',
    )
    .replaceAll(/\bthis\.request\(/gu, "this.reviewedRequest(")
    .replace(
      /\bfetch\(\s*this\.address \+ route,\s*requestOptions\(this\.key, \{ method, body, signal: abort\.signal \}\),\s*\)/u,
      "reviewedLoopbackCall()",
    );

const operations = {
  "bookmark-reads": { guards: readGuards, calls: readCalls },
  "bookmark-memberships": { guards: membershipGuards, calls: membershipCalls },
};

const maskBoundClient = (text, file, sources) => {
  const credentials = sources["connection-credentials.mjs"] ?? "";
  const transport = sources["karakeep.mjs"] ?? "";

  if (!retainsGuards(credentials, originGuards) || !retainsGuards(transport, transportGuards)) {
    return text;
  }

  return file === "karakeep" ? maskTransport(text) : maskOperations(text, operations[file]);
};

export const reviewKarakeepNetworkSource = (text, relative, relatedSources) => {
  const file = ownerPattern.exec(relative)?.[1];

  if (!file) {
    return { source: text, errors: [] };
  }

  if (file === "connection-credentials") {
    return {
      source: text,
      errors: retainsGuards(text, originGuards)
        ? []
        : [`${relative}: loopback origin guards must be retained`],
    };
  }

  const sources = { ...relatedSources, [`${file}.mjs`]: text };

  return { source: maskBoundClient(text, file, sources), errors: [] };
};
