import assert from "node:assert/strict";
import { authConfiguration } from "./auth.mjs";

const { origin, authParams, key } = authConfiguration;

export const request = (route, params = {}, headers = {}) =>
  new Request(`${origin}${route}`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", ...headers },
    body: new URLSearchParams(params),
  });

export const fields = function fields(html) {
  return Object.fromEntries(
    [...html.matchAll(/<input type="hidden" name="(?<name>[^"]+)" value="(?<value>[^"]*)"/gu)].map(
      (match) => [match[1], match[2]],
    ),
  );
};

export const start = async function start(auth, overrides = {}) {
  const response = await auth.handle(
    new Request(
      `${origin}/oauth/authorize?${new URLSearchParams({ ...authParams, ...overrides })}`,
    ),
  );

  const html = await response.text();
  const cookie = response.headers.get("set-cookie")?.split(";")[0];

  return { response, html, cookie, ...fields(html) };
};

export const formActionSources = function formActionSources(response) {
  const directive = response.headers
    .get("content-security-policy")
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("form-action "));

  return directive?.split(/\s+/u).slice(1);
};

export const assertConsentPages = (first, step) => {
  assert.equal(first.response.status, 200);
  assert.equal(first.response.headers.get("referrer-policy"), "same-origin");
  assert.match(first.response.headers.get("set-cookie"), /HttpOnly; Secure; SameSite=Lax/u);
  assert.match(first.response.headers.get("content-security-policy"), /frame-ancestors 'none'/u);
  assert.ok(first.flow && first.csrf);
  assert.equal(step.response.status, 200);
  assert.equal(step.response.headers.get("referrer-policy"), "same-origin");
  assert.equal(step.html.includes(key), false);
  assert.ok(step.html.includes("adacct_test"));
  assert.match(step.html, /<dt>Currency<\/dt><dd>EUR<\/dd>/u);
  assert.ok(step.html.includes("Europe/Berlin"));
  assert.equal(step.html.includes('<img src=x onerror="steal()">'), false);
  assert.ok(step.html.includes("&lt;img"));
  assert.notEqual(step.csrf, first.csrf);
};
