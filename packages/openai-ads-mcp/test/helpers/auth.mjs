import { createHash, randomBytes } from "node:crypto";
import { createAuth } from "../../src/auth.mjs";
import { createTestStore } from "./database.mjs";

const origin = "https://ads.example";
const resource = `${origin}/mcp`;
const redirectUri = "https://chatgpt.com/connector_platform_oauth_redirect";
const verifier = "v".repeat(64);
const challenge = createHash("sha256").update(verifier).digest("base64url");
const key = "advertiser-key-only-visible-in-the-form-post";

const authParams = {
  response_type: "code",
  client_id: "chatgpt",
  redirect_uri: redirectUri,
  resource,
  code_challenge: challenge,
  code_challenge_method: "S256",
  state: "client-state",
  scope: "ads:read ads:write offline_access",
};

export const authConfiguration = { origin, resource, redirectUri, verifier, key, authParams };

export const fixture = async function fixture(t, options = {}) {
  let clock = 1_800_000_000_000;

  const { store: databaseStore } = await createTestStore(t, {
    encryptionKey: randomBytes(32),
    now: () => clock,
  });

  const { storeOverrides = {}, ...authOptions } = options;
  const store = { ...databaseStore, ...storeOverrides };
  let calls = 0;

  const config = {
    publicOrigin: origin,
    oauthClients: [{ clientId: "chatgpt", redirectUris: [redirectUri] }],
    allowHttpLocalhost: false,
  };

  const auth = createAuth({
    config,
    store,
    verifyAdsKey: (candidate) =>
      Promise.try(() => {
        calls += 1;

        if (candidate !== key) {
          throw new Error(`sensitive upstream response ${candidate}`);
        }

        return {
          id: "adacct_test",
          name: '<img src=x onerror="steal()">',
          currency_code: "EUR",
          timezone: "Europe/Berlin",
        };
      }),
    ...authOptions,
  });

  return {
    auth,
    store,
    advance(ms) {
      clock += ms;
    },
    get calls() {
      return calls;
    },
  };
};
