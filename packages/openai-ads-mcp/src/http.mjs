import { AsyncLocalStorage } from "node:async_hooks";
import { createProtocolHandler } from "./http-protocol.mjs";
import { createAuth } from "./auth.mjs";
import { createStore } from "./store.mjs";
import { createAdsClient } from "./ads-client.mjs";
import { createCredentialService } from "./credentials.mjs";
import { HttpError, textResponse } from "./http-utils.mjs";
import { routePublic, serviceHome } from "./http-public-routes.mjs";
import { routeMcp } from "./http-mcp-route.mjs";
import { finishResponse } from "./http-response.mjs";

import { deadline, withSignal, holdResponse } from "./http-budget.mjs";
import { ADS_RESPONSE_BYTES, REQUEST_TIMEOUT_MS, OPERATION_TIMEOUT_MS } from "./http-limits.mjs";

const createRoute =
  ({ requests, auth, config, credentials, store, mcp }) =>
  async (request) => {
    const context = requests.getStore();
    const url = new URL(request.url);
    const response = await routePublic(request, url, { config, store });

    if (response) {
      return response;
    }

    const authResponse = await auth.handle(request);

    if (authResponse) {
      return authResponse;
    }

    const credentialResponse = await credentials.handle(request);

    if (credentialResponse) {
      return credentialResponse;
    }

    if (url.pathname === "/") {
      return serviceHome(request);
    }

    if (url.pathname !== "/mcp") {
      return textResponse("Not found.", 404);
    }

    return routeMcp(request, url, context, { auth, config, mcp, store });
  };

const createHttpHandler =
  ({ requests, route, config, requestTimeoutMs }) =>
  async (request) => {
    const budget = deadline(requestTimeoutMs, request.signal);
    const context = { budget, release: () => Promise.resolve() };
    let response;

    try {
      response = await budget.run(requests.run(context, () => route(request)));
    } catch (error) {
      await context.release();
      budget.dispose();

      return finishResponse(
        textResponse(
          error instanceof HttpError
            ? error.message
            : "Request failed. No credentials have been included in this response.",
          error instanceof HttpError ? error.status : 500,
        ),
        request,
        config,
      );
    }

    return holdResponse(finishResponse(response, request, config), budget, context.release);
  };

const validTimeout = (value, limit) => Number.isSafeInteger(value) && value >= 1 && value <= limit;

const runtimeDependencies = async ({ config, providedStore, fetchImpl, providedAuth, now }) => {
  const store = providedStore || (await createStore(config));
  const requests = new AsyncLocalStorage();
  const activeOperations = new Set();

  const auth =
    providedAuth ||
    createAuth({
      config,
      store,
      verifyAdsKey: (apiKey) =>
        createAdsClient({
          apiKey,
          fetchImpl: withSignal(fetchImpl, requests.getStore().budget.signal),
          maxResponseBytes: ADS_RESPONSE_BYTES,
        }).getAccount(),
      now,
    });

  return { store, requests, activeOperations, auth };
};

export const createApplication = async ({
  config,
  store: providedStore,
  fetchImpl = fetch,
  auth: providedAuth,
  now = Date.now,
  requestTimeoutMs = REQUEST_TIMEOUT_MS,
  operationTimeoutMs = OPERATION_TIMEOUT_MS,
}) => {
  if (
    !validTimeout(requestTimeoutMs, REQUEST_TIMEOUT_MS) ||
    !validTimeout(operationTimeoutMs, OPERATION_TIMEOUT_MS) ||
    operationTimeoutMs > requestTimeoutMs
  ) {
    throw new Error("Application deadlines must be within the bounded runtime limits.");
  }

  const { store, requests, activeOperations, auth } = await runtimeDependencies({
    config,
    providedStore,
    fetchImpl,
    providedAuth,
    now,
  });

  const credentials = createCredentialService({ config, store, auth, now });

  const mcp = createProtocolHandler({
    requests,
    store,
    fetchImpl,
    operationTimeoutMs,
    activeOperations,
    config,
    credentials,
  });

  const route = createRoute({ requests, auth, config, credentials, store, mcp });
  const handle = createHttpHandler({ requests, route, config, requestTimeoutMs });

  const close = async function close() {
    await mcp.close();
    await Promise.allSettled(activeOperations);
    await store.close();
  };

  return { handle, close, auth };
};
