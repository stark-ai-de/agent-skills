import { authConfiguration } from "./auth.mjs";

const { origin, authParams } = authConfiguration;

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
