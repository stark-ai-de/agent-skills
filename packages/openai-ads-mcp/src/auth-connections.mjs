import { readForm } from "./auth-form.mjs";
import { methodError } from "./auth-http.mjs";

const allowUnlock = async function allowUnlock(request, { allow, store }) {
  return (
    (await allow(request, "unlock", 5)) && (await store.allowRate("unlock:global", 120, 60_000))
  );
};

const unlock = async function unlock(request, { input, session, flow }, context) {
  const { blocked, keyPattern, managementPage, store, tooMany } = context;

  if (!(await allowUnlock(request, context))) {
    return tooMany();
  }

  const candidate = input.api_key?.trim();

  if (!keyPattern.test(candidate ?? "")) {
    return managementPage(session, "No active connection could be unlocked with this key.", 401);
  }

  if (!(await store.consumeFlow(flow.id, flow.revision))) {
    return blocked();
  }

  const count = await store.bindBrowserByKey(session, candidate);

  return managementPage(
    session,
    count
      ? "Your matching connections are unlocked."
      : "No active connection could be unlocked with this key.",
    count ? 200 : 401,
  );
};

const revoke = async function revoke(input, session, flow, context) {
  const { blocked, managementPage, store } = context;

  if (!(await store.consumeFlow(flow.id, flow.revision))) {
    return blocked();
  }

  if (!(await store.revokeBrowserGrant(session, input.grant_id))) {
    return blocked();
  }

  return managementPage(
    session,
    "The connection was disconnected and its stored Ads key was removed.",
  );
};

const postConnections = async function postConnections(request, context) {
  const { blocked, checkedFlow, sessionFrom, tokenPattern } = context;

  const { parameters: input, response } = await readForm(request);

  if (response) {
    return response;
  }

  const session = sessionFrom(request);
  const flow = await checkedFlow(request, input, session);

  if (!flow || flow.step !== "manage") {
    return blocked();
  }

  if (input.stage === "unlock") {
    return unlock(request, { input, session, flow }, context);
  }

  if (input.stage === "revoke" && tokenPattern.test(input.grant_id ?? "")) {
    return revoke(input, session, flow, context);
  }

  return blocked();
};

export const handleConnections = async function handleConnections(request, context) {
  const { allow, managementPage, randomToken, sessionFrom, tooMany } = context;

  if (request.method === "GET") {
    if (!(await allow(request, "connections", 60))) {
      return tooMany();
    }

    return managementPage(sessionFrom(request) ?? randomToken());
  }

  if (request.method !== "POST") {
    return methodError("GET, POST");
  }

  return postConnections(request, context);
};
