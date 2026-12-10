import { checkedUrl } from "./config-deployment.mjs";

const parseClients = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    // Do not surface parser excerpts from secret configuration.
  }
};

const validClientId = (id) =>
  Object(id) !== id && String(id) === id && /^[a-zA-Z0-9._:-]{1,128}$/u.test(id);

const oauthClient = (client, ids, allowHttpLocalhost) => {
  const id = client?.clientId;

  if (!validClientId(id) || ids.has(id)) {
    throw new Error("Each OAuth client requires a unique bounded clientId.");
  }

  ids.add(id);

  if (
    !Array.isArray(client.redirectUris) ||
    client.redirectUris.length < 1 ||
    client.redirectUris.length > 20
  ) {
    throw new Error("Each OAuth client requires explicit redirect URIs.");
  }

  const redirectUris = client.redirectUris.map(
    (uri) => checkedUrl(uri, "OAuth redirect", allowHttpLocalhost).href,
  );

  return Object.freeze({ clientId: id, redirectUris: Object.freeze([...new Set(redirectUris)]) });
};

export const parseOAuthClients = (text, allowHttpLocalhost) => {
  const clients = parseClients(text);

  if (clients === undefined) {
    throw new Error(
      "ADS_OAUTH_CLIENTS must contain a JSON array of explicitly registered clients.",
    );
  }

  if (!Array.isArray(clients) || clients.length < 1 || clients.length > 20) {
    throw new Error("ADS_OAUTH_CLIENTS requires one to twenty explicit clients.");
  }

  const ids = new Set();

  return clients.map((client) => oauthClient(client, ids, allowHttpLocalhost));
};
