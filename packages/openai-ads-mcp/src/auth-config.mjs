import { z } from "zod";

import { oauthFormAction } from "./auth-ui.mjs";

const clientIdSchema = z.string().min(1).max(256);
const loopbackHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);

const validateRedirect = function validateRedirect(redirect, allowHttpLocalhost) {
  const url = new URL(redirect);
  const local = allowHttpLocalhost && loopbackHosts.has(url.hostname);

  if (
    (url.protocol !== "https:" && !(url.protocol === "http:" && local)) ||
    url.hash ||
    url.username ||
    url.password
  ) {
    throw new Error("OAuth redirect URIs must use HTTPS and contain no fragment or credentials.");
  }

  oauthFormAction(redirect);
};

const validateClients = function validateClients(config) {
  const clients = new Map(
    config.oauthClients.map((client) => [client.clientId, new Set(client.redirectUris)]),
  );

  if (!clients.size || clients.size !== config.oauthClients.length) {
    throw new Error("OAuth clients must have unique identifiers.");
  }

  for (const [clientId, redirects] of clients) {
    if (!clientIdSchema.safeParse(clientId).success || !redirects.size) {
      throw new Error("Every OAuth client requires an identifier and exact redirect URIs.");
    }

    for (const redirect of redirects) {
      validateRedirect(redirect, config.allowHttpLocalhost);
    }
  }

  return clients;
};

export const validateOAuthConfig = function validateOAuthConfig(config) {
  const { origin } = new URL(config.publicOrigin);
  const resource = `${origin}/mcp`;
  const secure = origin.startsWith("https://");
  const originUrl = new URL(origin);

  if (!secure && !(config.allowHttpLocalhost && loopbackHosts.has(originUrl.hostname))) {
    throw new Error(
      "OAuth requires HTTPS; only explicitly enabled loopback development may use HTTP.",
    );
  }

  const clients = validateClients(config);

  return { origin, resource, secure, clients };
};
