import assert from "node:assert/strict";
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
  return await auth.handle(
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

export const unlockManagement = async (auth) => {
  const management = await auth.handle(new Request(`${origin}/connections`));
  assert.equal(management.headers.get("referrer-policy"), "same-origin");
  const [cookie] = management.headers.get("set-cookie").split(";");
  const html = await management.text();
  assert.equal(html.includes("adacct_test"), false);
  const form = fields(html);

  const wrongOrigin = await auth.handle(
    request(
      "/connections",
      { ...form, stage: "unlock", api_key: key },
      { cookie, origin: "https://evil.example" },
    ),
  );

  const unlocked = await auth.handle(
    request("/connections", { ...form, stage: "unlock", api_key: key }, { cookie, origin }),
  );

  const unlockedHtml = await unlocked.text();
  assert.deepEqual([wrongOrigin.status, unlocked.status], [403, 200]);
  assert.equal(unlockedHtml.includes(key), false);
  assert.ok(unlockedHtml.includes("adacct_test"));

  return { cookie, next: fields(unlockedHtml) };
};

export const assertApprovalCallback = (approved) => {
  assert.equal(approved.status, 303);
  assert.equal(approved.headers.get("referrer-policy"), "no-referrer");
  const callback = new URL(approved.headers.get("location"));
  assert.equal(callback.origin, "https://chatgpt.com");
  assert.equal(callback.searchParams.get("state"), "client-state");
  assert.equal(callback.searchParams.get("iss"), origin);

  return callback.searchParams.get("code");
};
