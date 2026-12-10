import { setTimeout as waitForTimeout } from "node:timers/promises";
import { createApplication } from "../../src/http.mjs";
import { createTestStore } from "./database.mjs";
import { createMockAdsService } from "./ads-client.mjs";
import { integrationAuthorization } from "./integration-auth.mjs";

const { origin, redirectUri } = integrationAuthorization;

export const fixture = async function fixture(
  t,
  { blockCampaigns = false, responsePadding = 0, ...applicationOptions } = {},
) {
  const { calls, pending, fetchImpl } = createMockAdsService({ blockCampaigns, responsePadding });

  const config = {
    publicOrigin: origin,
    allowedOrigins: [origin, "https://chatgpt.com"],
    oauthClients: [{ clientId: "chatgpt", redirectUris: [redirectUri] }],
    allowHttpLocalhost: false,
    openaiAppsChallenge: "synthetic-challenge",
    port: 8789,
    host: "127.0.0.1",
    cronSecret: "synthetic-cron-secret-".repeat(3),
  };

  const database = await createTestStore(t);
  const { store } = database;

  const application = await createApplication({ config, store, fetchImpl, ...applicationOptions });
  t.after(() => application.close());

  return { application, config, calls, pending, database, fetchImpl };
};

export const waitForPendingCampaigns = async (pending, remaining = 100) => {
  if (pending.length >= 6 || remaining === 0) {
    return;
  }

  await waitForTimeout(10);

  return waitForPendingCampaigns(pending, remaining - 1);
};

export const deferLeaseAcquisition = (database) => {
  const { promise: gate, resolve: resumeAcquire } = Promise.withResolvers();

  const { promise: acquiredPromise, resolve: acquired } = Promise.withResolvers();

  let releases = 0;
  const { promise: releasedPromise, resolve: released } = Promise.withResolvers();

  const store = {
    ...database.store,
    async acquireLease(input) {
      const id = await database.store.acquireLease(input);
      acquired();
      await gate;

      return id;
    },
    async releaseLease(id) {
      releases += 1;
      await database.store.releaseLease(id);
      released();
    },
  };

  return { store, resumeAcquire, acquiredPromise, releasedPromise, releaseCount: () => releases };
};
