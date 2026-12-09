import { createHash } from "node:crypto";
import { createTestStore } from "./database.mjs";

const resource = "https://ads.example/mcp";
const redirectUri = "https://chatgpt.com/connector_platform_oauth_redirect";
const verifier = "a".repeat(64);
const codeChallenge = createHash("sha256").update(verifier).digest("base64url");

const authorization = {
  clientId: "chatgpt",
  redirectUri,
  resource,
  codeChallenge,
  apiKey: "ads-test-secret-account-one",
  account: { id: "adacct_one", name: "Account One" },
  scopes: ["ads:read", "ads:write", "offline_access"],
};

export const fixture = async function fixture(t, options = {}) {
  let timestamp = 1_800_000_000_000;
  const f = await createTestStore(t, { ...options, now: () => timestamp });

  return {
    ...f,
    get store() {
      return f.store;
    },
    advance(ms) {
      timestamp += ms;
    },
  };
};

export const connect = async function connect(store, overrides = {}) {
  const code = await store.createAuthorizationCode({ ...authorization, ...overrides });
  const input = { code, clientId: "chatgpt", redirectUri, resource, codeVerifier: verifier };

  return { code, input, tokens: await store.exchangeCode(input) };
};

export const principal = (store, tokens) =>
  store.authenticate({ token: tokens.access_token, resource });

export const authorizationContext = { resource, redirectUri, verifier, authorization };
