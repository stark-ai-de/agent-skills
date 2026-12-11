import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";

const origin = "https://ads.example.test";
const redirectUri = "https://chatgpt.com/connector_platform_oauth_redirect";
const verifier = "test-pkce-proof-".repeat(5);

export const integrationAuthorization = { origin, redirectUri, verifier };

export const fields = (html) =>
  Object.fromEntries(
    [...html.matchAll(/<input type="hidden" name="(?<name>[^"]+)" value="(?<value>[^"]*)"/gu)].map(
      (match) => [match[1], match[2]],
    ),
  );

export const postForm = async function postForm(app, path, values, cookie) {
  return await app.handle(
    new Request(`${origin}${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        ...(cookie && { cookie, origin }),
      },
      body: new URLSearchParams(values),
    }),
  );
};

export const connect = async function connect(app, key, write = true) {
  const query = new URLSearchParams({
    response_type: "code",
    client_id: "chatgpt",
    redirect_uri: redirectUri,
    resource: `${origin}/mcp`,
    scope: "ads:read ads:write offline_access",
    state: randomBytes(16).toString("hex"),
    code_challenge_method: "S256",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
  });

  const first = await app.handle(new Request(`${origin}/oauth/authorize?${query}`));
  assert.equal(first.status, 200, await first.clone().text());
  assert.equal(first.headers.get("referrer-policy"), "same-origin");
  const [cookie] = first.headers.getSetCookie()[0].split(";");

  const keyStep = await postForm(
    app,
    "/oauth/authorize",
    { ...fields(await first.text()), api_key: key },
    cookie,
  );

  assert.equal(keyStep.status, 200, await keyStep.clone().text());
  assert.equal(keyStep.headers.get("referrer-policy"), "same-origin");

  const approved = await postForm(
    app,
    "/oauth/authorize",
    { ...fields(await keyStep.text()), decision: "approve", allow_write: write ? "yes" : "" },
    cookie,
  );

  assert.equal(approved.status, 303, await approved.clone().text());
  const callback = new URL(approved.headers.get("location"));

  const exchanged = await postForm(app, "/oauth/token", {
    grant_type: "authorization_code",
    code: callback.searchParams.get("code"),
    client_id: "chatgpt",
    redirect_uri: redirectUri,
    resource: `${origin}/mcp`,
    code_verifier: verifier,
  });

  assert.equal(exchanged.status, 200, await exchanged.clone().text());

  return { ...(await exchanged.json()), cookie };
};

export const assertProtectedResourceDiscovery = async (app, calls) => {
  const anonymous = await app.handle(new Request(`${origin}/mcp`, { method: "POST" }));
  assert.equal(anonymous.status, 401);
  assert.match(anonymous.headers.get("www-authenticate"), /oauth-protected-resource\/mcp/u);

  const discoveryResponse = await app.handle(
    new Request(`${origin}/.well-known/oauth-protected-resource/mcp`),
  );

  const discovery = await discoveryResponse.json();

  assert.equal(discovery.resource, `${origin}/mcp`);
  assert.equal(calls.length, 0);
};
