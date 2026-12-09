import { AUTH_TTL, tokenDigest } from "./store.mjs";
import { responseHeaders } from "./auth-http.mjs";
import { connectionsPage, errorPage, oauthFormAction } from "./auth-ui.mjs";

const browserSession = (cookieName, tokenPattern) => (request) => {
  const matches = (request.headers.get("cookie") ?? "")
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part.startsWith(`${cookieName}=`));

  if (matches.length !== 1) {
    return null;
  }

  const value = matches[0].slice(cookieName.length + 1);

  return tokenPattern.test(value) ? value : null;
};

export const createBrowserSupport = function createBrowserSupport({
  clients,
  origin,
  randomToken,
  secure,
  store,
  tokenPattern,
}) {
  const cookieName = secure ? "__Host-stark_ads_oauth" : "stark_ads_oauth_dev";

  const cookie = (session, ttl = AUTH_TTL.browser) =>
    `${cookieName}=${session}; Path=/; Max-Age=${Math.floor(ttl / 1000)}; HttpOnly; ${secure ? "Secure; " : ""}SameSite=Lax`;

  const sessionFrom = browserSession(cookieName, tokenPattern);

  const pageOptions = (extra = {}) => ({ origin, ...extra });

  const blocked = (
    message = "This connection has expired or could not be verified.",
    status = 403,
  ) => errorPage(message, pageOptions({ status }));

  const redirect = (flow, parameters) => {
    if (!clients.get(flow.clientId)?.has(flow.redirectUri)) {
      throw new Error("OAuth redirect is not registered for this client.");
    }

    const location = new URL(flow.redirectUri);
    // Every allowed callback includes issuer identification, including denials.
    location.searchParams.set("iss", origin);
    location.searchParams.set("state", flow.state);

    for (const [key, value] of Object.entries(parameters)) {
      location.searchParams.set(key, value);
    }

    return new Response(null, {
      status: 303,
      headers: {
        ...responseHeaders,
        location: location.href,
        "content-security-policy": `default-src 'none'; form-action ${oauthFormAction(flow.redirectUri)}; base-uri 'none'; frame-ancestors 'none'`,
      },
    });
  };

  const managementPage = async (session, message, status = 200) => {
    const flow = await store.createFlow({
      step: "manage",
      sessionHash: tokenDigest(session),
      csrf: randomToken(),
    });

    return connectionsPage(
      flow,
      await store.listBrowserGrants(session),
      pageOptions({ message, status, cookie: cookie(session) }),
    );
  };

  return { blocked, cookie, managementPage, pageOptions, redirect, sessionFrom };
};
