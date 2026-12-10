import assert from "node:assert/strict";
import { createHash } from "node:crypto";

export const streamingApplication = (observed, onClose) => ({
  handle: (request) =>
    Promise.try(() => {
      observed.push(request);
      let sent = false;

      return new Response(
        new ReadableStream({
          pull(controller) {
            if (sent) {
              controller.enqueue(new TextEncoder().encode("data: last\n\n"));
              controller.close();
            } else {
              sent = true;
              controller.enqueue(new TextEncoder().encode("data: first\n\n"));
            }
          },
        }),
        {
          headers: [
            ["content-type", "text/event-stream"],
            ["cache-control", "public, max-age=3600"],
            ["set-cookie", "first=1; Path=/; Secure; HttpOnly"],
            ["set-cookie", "second=2; Path=/; Secure; HttpOnly"],
          ],
        },
      );
    }),
  close: () => Promise.try(onClose),
});

export const assertCronRejections = async (runtime, deploymentOrigin, cronHeaders) => {
  const invalidRoutes = [
    [`${deploymentOrigin}/internal/prune`, "POST", cronHeaders],
    [`${deploymentOrigin}/internal/prune?caller=value`, "GET", cronHeaders],
    [`${deploymentOrigin}/internal/prune`, "GET", { ...cronHeaders, host: "evil.example" }],
    [
      "https://other-deployment.vercel.app/internal/prune",
      "GET",
      {
        ...cronHeaders,
        host: "other-deployment.vercel.app",
      },
    ],
    [`${deploymentOrigin}/mcp`, "POST", cronHeaders],
    [`${deploymentOrigin}/oauth/authorize`, "GET", cronHeaders],
    [`${deploymentOrigin}/health`, "GET", cronHeaders],
    [`${deploymentOrigin}/credentials/${"a".repeat(43)}`, "GET", cronHeaders],
  ];

  await Promise.all(
    invalidRoutes.map(async ([url, method, headers]) => {
      const rejected = await runtime.fetch(new Request(url, { method, headers }));
      assert.equal(rejected.status, 400, `${method} ${url}`);
      await rejected.text();
    }),
  );
};

export const credentialHandoff = async (database, config) => {
  const origin = config.publicOrigin;
  const [{ clientId, redirectUris }] = config.oauthClients;
  const [redirectUri] = redirectUris;
  const resource = `${origin}/mcp`;
  const verifier = "synthetic-verifier-".repeat(4);
  const apiKey = "synthetic-advertiser-download-key";

  const code = await database.store.createAuthorizationCode({
    clientId,
    redirectUri,
    resource,
    codeChallenge: createHash("sha256").update(verifier).digest("base64url"),
    apiKey,
    account: { id: "adacct_vercel_download" },
    scopes: ["ads:read", "ads:write"],
  });

  const tokens = await database.store.exchangeCode({
    code,
    clientId,
    redirectUri,
    resource,
    codeVerifier: verifier,
  });

  const principal = await database.store.authenticate({ token: tokens.access_token, resource });

  const handoff = await database.store.createSecretHandoff({
    grantId: principal.grantId,
    operation: "ads_create_conversion_key",
    value: { api_key: "synthetic-generated-conversion-key" },
  });

  return { apiKey, downloadUrl: `${origin}/credentials/${handoff.id}` };
};
