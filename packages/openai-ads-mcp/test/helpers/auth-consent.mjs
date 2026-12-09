import { authConfiguration } from "./auth.mjs";
import { request, fields } from "./auth-browser.mjs";

const { origin, resource, redirectUri, verifier, key } = authConfiguration;

export const consent = async function consent(auth, first, overrides = {}) {
  const response = await auth.handle(
    request(
      "/oauth/authorize",
      { flow: first.flow, csrf: first.csrf, stage: "key", api_key: key, ...overrides },
      { cookie: first.cookie, origin },
    ),
  );

  const html = await response.text();

  return { response, html, cookie: first.cookie, ...fields(html) };
};

export const approve = async function approve(auth, step, overrides = {}) {
  return auth.handle(
    request(
      "/oauth/authorize",
      {
        flow: step.flow,
        csrf: step.csrf,
        stage: "consent",
        decision: "approve",
        allow_write: "yes",
        ...overrides,
      },
      { cookie: step.cookie, origin },
    ),
  );
};

export const exchange = async function exchange(auth, code, overrides = {}) {
  const response = await auth.handle(
    request("/oauth/token", {
      grant_type: "authorization_code",
      code,
      code_verifier: verifier,
      client_id: "chatgpt",
      redirect_uri: redirectUri,
      resource,
      ...overrides,
    }),
  );

  return { response, data: await response.json() };
};
