import { AdsClientError, createAdsClient } from "./ads-client.mjs";
import { acquireLease, deadline, withSignal } from "./http-budget.mjs";
import { ADS_RESPONSE_BYTES } from "./http-limits.mjs";

const matchesGrant = (current, principal, operation) =>
  current.grantId === principal.grantId &&
  current.accountId === principal.accountId &&
  current.apiKey === principal.apiKey &&
  current.scopes.includes(operation.scope);

const authorizedFetch =
  ({ context, principal }, operation, dispatch) =>
  async (url, init) => {
    let response;

    try {
      await context.authenticate((current) => {
        if (matchesGrant(current, principal, operation)) {
          response = Promise.resolve(dispatch(url, init));
          // Observe early network failures while the DB commits.
          response.catch(() => {
            // The operation promise owns the failure; this handler observes settlement.
          });
        }
      });
    } catch (error) {
      // Preserve the operation lease until a dispatched request settles.
      await response?.catch(() => {
        // The operation promise owns the failure; this handler observes settlement.
      });
      throw error;
    }

    if (!response) {
      throw new AdsClientError(
        "authorization_changed",
        "The Ads connection expired, was disconnected, or no longer authorizes this operation.",
        { status: 401 },
      );
    }

    return response;
  };

const targetingLease = async (operation, input, { store, principal }) => {
  if (operation.name !== "ads_update_campaign" || input.body?.targeting === undefined) {
    return null;
  }

  const release = await acquireLease(
    store,
    "campaign-targeting",
    JSON.stringify([principal.accountId, input.campaign_id]),
    1,
  );

  if (!release) {
    throw new AdsClientError(
      "targeting_busy",
      "Campaign targeting is busy. Inspect its current state once the other operation finishes.",
      { status: 409 },
    );
  }

  return release;
};

const exceedsDeliveryLimit = (value) =>
  Buffer.byteLength(JSON.stringify(value)) > ADS_RESPONSE_BYTES;

const deliveryError = (error, operation) => {
  if (!(error instanceof AdsClientError)) {
    return error;
  }

  if (error.code === "response_too_large" && !operation.readOnly) {
    return new AdsClientError(
      "response_too_large",
      "The Ads API may have applied the write, but its response is too large for delivery. Inspect resource/job state before any retry.",
      { status: error.status, uncertain: true },
    );
  }

  if (error.details && exceedsDeliveryLimit(error.details)) {
    return new AdsClientError(error.code, error.message, {
      status: error.status,
      uncertain: error.uncertain,
    });
  }

  return error;
};

const runClient = async ({ operation, input, options }, dependencies, budget) => {
  const { fetchImpl, principal } = dependencies;

  const dispatch = withSignal(fetchImpl, budget.signal);

  const client = createAdsClient({
    apiKey: principal.apiKey,
    expectedAccountId: principal.accountId,
    fetchImpl: authorizedFetch(dependencies, operation, dispatch),
    maxResponseBytes: ADS_RESPONSE_BYTES,
  });
  // The operation lease stays held until the upstream work and readback settle.

  const result = await client.execute(operation, input, options);

  if (exceedsDeliveryLimit(result)) {
    throw new AdsClientError(
      "response_too_large",
      operation.readOnly
        ? "The result is too large for delivery. Reduce the query or page size."
        : "The Ads API may have applied the write, but the result is too large for delivery. Inspect resource/job state before any retry.",
      { uncertain: !operation.readOnly },
    );
  }

  return result;
};

const execute = async ({ operation, input, options }, dependencies) => {
  const { context, store, principal, operationTimeoutMs } = dependencies;

  const budget = deadline(
    Math.max(1, Math.min(operationTimeoutMs, context.budget.expiresAt - Date.now())),
    context.budget.signal,
  );

  let release;
  let releaseTargeting;

  try {
    budget.signal.throwIfAborted();

    release = await acquireLease(store, "ads-operation", principal.grantId);

    if (!release) {
      throw new AdsClientError(
        "rate_limited",
        "Too many simultaneous Ads operations. Wait for current operations to finish.",
        { status: 429 },
      );
    }

    budget.signal.throwIfAborted();

    releaseTargeting = await targetingLease(operation, input, dependencies);

    return await runClient({ operation, input, options }, dependencies, budget);
  } catch (error) {
    const normalized = deliveryError(error, operation);

    if (normalized !== error) {
      throw normalized;
    }

    throw error;
  } finally {
    budget.dispose();
    await releaseTargeting?.();
    await release?.();
  }
};

export const createToolExecutor = (dependencies) => ({
  execute(operation, input, options) {
    const { activeOperations } = dependencies;
    const work = execute({ operation, input, options }, dependencies);

    activeOperations.add(work);
    work
      .finally(() => activeOperations.delete(work))
      .catch(() => {
        // The operation promise owns the failure; this handler observes settlement.
      });

    return work;
  },
});
