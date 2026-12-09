import http from "node:http";
import { handleLists } from "./helper-server-lists.mjs";
import { handleBookmarkCollection } from "./helper-server-bookmarks.mjs";
import { handleBookmarkItem } from "./helper-server-content.mjs";

const readPayload = async function readPayload(req) {
  let raw = "";

  for await (const chunk of req) {
    raw += chunk;
  }

  return raw ? JSON.parse(raw) : {};
};

const authorizationStatus = function authorizationStatus(method, key) {
  if (!["Bearer test-secret", "Bearer read-secret", "Bearer wrong-secret"].includes(key)) {
    return 401;
  }

  if (method !== "GET" && key === "Bearer read-secret") {
    return 403;
  }

  return 0;
};

const handleRequest = async function handleRequest(req, res, state) {
  const url = new URL(req.url, "http://localhost");
  const parts = url.pathname.split("/").filter(Boolean).slice(2);
  const key = req.headers.authorization;

  const send = (value, code = 200) => {
    res.writeHead(code, { "content-type": "application/json" });
    res.end(JSON.stringify(value));
  };

  state.requests.push({ method: req.method, path: url.pathname });

  const status = authorizationStatus(req.method, key);

  if (status) {
    return send({}, status);
  }

  let payload = {};

  if (req.method !== "GET") {
    payload = await readPayload(req);
    state.writes.push({ method: req.method, path: url.pathname, payload });
  }

  if (parts.join("/") === "users/me") {
    return send({ id: key === "Bearer wrong-secret" ? "other" : "account" });
  }

  const context = { req, res, url, parts, payload, state, send };

  if (parts[0] === "lists") {
    return handleLists(context);
  }

  if (parts[0] !== "bookmarks") {
    return send({}, 404);
  }

  return parts.length === 1 ? handleBookmarkCollection(context) : handleBookmarkItem(context);
};

export const createTestServer = function createTestServer(state) {
  return http.createServer((req, res) => handleRequest(req, res, state));
};
