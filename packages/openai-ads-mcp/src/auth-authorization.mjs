import { readForm } from "./auth-form.mjs";
import { methodError } from "./auth-http.mjs";
import { consentPage, keyPage } from "./auth-ui.mjs";
import { AUTH_TTL, tokenDigest } from "./store.mjs";
import { z } from "zod";

const accountId = z.string().regex(/^[A-Za-z0-9_-]{1,200}$/u);
const accountText = z.string();

const parseAccount = function parseAccount(found) {
  const id = accountId.parse(found?.id);
  const account = { id };

  for (const name of ["name", "timezone"]) {
    const value = accountText.safeParse(found[name]);

    if (value.success) {
      account[name] = value.data.slice(0, 512);
    }
  }

  const currency = accountText.safeParse(found.currency_code);

  if (currency.success) {
    account.currency = currency.data.slice(0, 16);
  }

  return account;
};

const allowKey = async function allowKey(request, flow, { allow, store }) {
  return (
    (await allow(request, "key", 30)) &&
    (await store.allowRate(`key:flow:${flow.id}`, 5, AUTH_TTL.flow)) &&
    (await store.allowRate("key:global", 300, 60_000))
  );
};

const verifyAccount = async function verifyAccount(candidate, verifying, flow, context) {
  const { blocked, pageOptions, store, verifyAdsKey } = context;

  try {
    return { account: parseAccount(await verifyAdsKey(candidate)) };
  } catch {
    const reset = await store.updateFlow(verifying.id, verifying.revision, {
      ...flow,
      step: "key",
    });

    return {
      response: reset
        ? keyPage(
            reset,
            pageOptions({
              status: 401,
              message:
                "The Ads account could not be verified. Check the Advertiser API key and try again.",
            }),
          )
        : blocked(),
    };
  }
};

const startAuthorization = async function startAuthorization(request, url, context) {
  const {
    allow,
    authorizationInput,
    blocked,
    cookie,
    pageOptions,
    randomToken,
    sessionFrom,
    store,
    tooMany,
  } = context;

  if (
    !(await allow(request, "authorize", 120)) ||
    !(await store.allowRate("authorize:global", 1000, 60_000))
  ) {
    return tooMany();
  }

  const input = authorizationInput(url);

  if (!input) {
    return blocked(
      "The OAuth client, redirect URI, resource, scope, state, or PKCE request is invalid.",
      400,
    );
  }

  const session = sessionFrom(request) ?? randomToken();

  const flow = await store.createFlow({
    ...input,
    step: "key",
    sessionHash: tokenDigest(session),
    csrf: randomToken(),
  });

  return keyPage(flow, pageOptions({ cookie: cookie(session) }));
};

const verifyKey = async function verifyKey(request, parameters, flow, context) {
  const { blocked, keyPattern, pageOptions, randomToken, store, tooMany } = context;

  if (!(await allowKey(request, flow, context))) {
    return tooMany();
  }

  const candidate = parameters.api_key?.trim();

  if (!keyPattern.test(candidate ?? "")) {
    return keyPage(
      flow,
      pageOptions({
        status: 401,
        message: "Enter a valid Advertiser API key from Ads Manager Settings.",
      }),
    );
  }
  // Reserve the transaction before network verification, so concurrent posts cannot bind different keys.

  const verifying = await store.updateFlow(flow.id, flow.revision, {
    ...flow,
    step: "verifying",
  });

  if (!verifying) {
    return blocked();
  }

  const { account, response } = await verifyAccount(candidate, verifying, flow, context);

  if (response) {
    return response;
  }

  const next = await store.updateFlow(verifying.id, verifying.revision, {
    ...flow,
    step: "consent",
    csrf: randomToken(),
    apiKey: candidate,
    account,
  });

  return next ? consentPage(next, pageOptions()) : blocked();
};

const finishConsent = async function finishConsent(parameters, flow, session, context) {
  const { blocked, cookie, redirect, store } = context;

  const consumed = await store.consumeFlow(flow.id, flow.revision);

  if (!consumed) {
    return blocked();
  }

  if (parameters.decision === "deny") {
    return redirect(consumed, {
      error: "access_denied",
      error_description: "The account owner declined this connection.",
    });
  }

  const scopes = consumed.scopes.filter(
    (scope) => scope !== "ads:write" || parameters.allow_write === "yes",
  );

  const code = await store.createAuthorizationCode({
    ...consumed,
    scopes,
    browserSession: session,
  });

  const result = redirect(consumed, { code });
  result.headers.set("set-cookie", cookie(session));

  return result;
};

const postAuthorization = async function postAuthorization(request, context) {
  const { blocked, checkedFlow, sessionFrom } = context;

  const { parameters, response } = await readForm(request);

  if (response) {
    return response;
  }

  const session = sessionFrom(request);
  const flow = await checkedFlow(request, parameters, session);

  if (!flow) {
    return blocked();
  }

  if (parameters.stage === "key" && flow.step === "key") {
    return verifyKey(request, parameters, flow, context);
  }

  if (
    parameters.stage === "consent" &&
    flow.step === "consent" &&
    ["approve", "deny"].includes(parameters.decision)
  ) {
    return finishConsent(parameters, flow, session, context);
  }

  return blocked();
};

export const handleAuthorization = async function handleAuthorization(request, url, context) {
  if (request.method === "GET") {
    return await startAuthorization(request, url, context);
  }

  if (request.method !== "POST") {
    return methodError("GET, POST");
  }

  return await postAuthorization(request, context);
};
