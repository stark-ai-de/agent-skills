import assert from "node:assert/strict";
import { setTimeout as waitForTimeout } from "node:timers/promises";
import { createAdsClient } from "../../src/ads-client.mjs";
import { OPERATION_BY_NAME } from "../../src/operations.mjs";

export const account = {
  id: "adacct_test",
  name: "Test account",
  currency_code: "EUR",
  timezone: "Europe/Berlin",
};

export const key = "test-advertiser-key-never-expose";

export const mockClient = function mockClient(responses, options = {}) {
  const calls = [];

  const client = createAdsClient({
    apiKey: key,
    expectedAccountId: account.id,
    ...options,
    fetchImpl: (url, init) =>
      Promise.try(() => {
        calls.push({ url: new URL(url), init });
        const response = responses.shift();

        if (response instanceof Error) {
          throw response;
        }

        return response instanceof Response ? response : Response.json(response);
      }),
  });

  return { client, calls };
};

export const execute = (client, name, args, extra) =>
  client.execute(OPERATION_BY_NAME.get(name), { expected_account_id: account.id, ...args }, extra);

const accountSuffixes = new Map([
  ["synthetic-advertiser-key-a", "a"],
  ["synthetic-advertiser-key-b", "b"],
]);

const campaignList = async (suffix, pending, blockCampaigns) => {
  if (blockCampaigns) {
    const blocked = Promise.withResolvers();
    pending.push(blocked.resolve);
    await blocked.promise;
  }

  await waitForTimeout(suffix === "a" ? 8 : 1);

  return Response.json({
    data: [{ id: `campaign_${suffix}`, name: `Campaign ${suffix}` }],
    has_more: false,
  });
};

const paddedCampaign = (campaign, responsePadding) => ({
  ...campaign,
  ...(responsePadding && { padding: "x".repeat(responsePadding) }),
});

const campaignResponse = async function campaignResponse({
  url,
  options,
  suffix,
  pending,
  campaigns,
  blockCampaigns,
  responsePadding,
}) {
  if (url.pathname === "/v1/campaigns" && options.method === "GET") {
    return await campaignList(suffix, pending, blockCampaigns);
  }

  if (url.pathname === "/v1/campaigns" && options.method === "POST") {
    const campaign = paddedCampaign(
      { id: `campaign_${suffix}`, ...JSON.parse(options.body) },
      responsePadding,
    );

    campaigns.set(suffix, campaign);

    return Response.json(campaign);
  }

  if (url.pathname === `/v1/campaigns/campaign_${suffix}`) {
    return Response.json(
      campaigns.get(suffix) ??
        paddedCampaign({ id: `campaign_${suffix}`, status: "paused" }, responsePadding),
    );
  }

  return null;
};

const staticAdsResponse = function staticAdsResponse(url, options, suffix) {
  if (url.pathname === "/v1/ad_account") {
    return Response.json({
      id: `adacct_${suffix}`,
      name: `Account ${suffix}`,
      legal_name: "Fixture Legal Name",
      preview_url: "https://preview.example.test/private-preview",
      currency_code: "EUR",
      timezone: "Europe/Berlin",
    });
  }

  if (url.pathname === "/v1/conversions/api_keys" && options.method === "POST") {
    return Response.json({
      id: "capi_test",
      name: "Test integration",
      api_key: "generated-synthetic-capi-secret",
    });
  }

  if (url.pathname === "/v1/uploads" && options.method === "POST") {
    assert.equal(options.body.get("file").size, 2 * 1024 * 1024);

    return Response.json({ id: "file_test", file_id: "file_test" });
  }

  return null;
};

export const createMockAdsService = function createMockAdsService({
  blockCampaigns,
  responsePadding,
}) {
  const calls = [];
  const pending = [];
  const campaigns = new Map();

  const fetchImpl = async (url, options) => {
    assert.equal(url.origin, "https://api.ads.openai.com");
    assert.equal(options.redirect, "error");
    const credential = options.headers.Authorization.slice(7);
    const suffix = accountSuffixes.get(credential) ?? null;
    calls.push({ path: url.pathname, method: options.method, account: suffix });

    if (!suffix) {
      return Response.json({ error: { message: "Invalid key" } }, { status: 401 });
    }

    const direct = staticAdsResponse(url, options, suffix);

    if (direct) {
      return direct;
    }

    const campaign = await campaignResponse({
      url,
      options,
      suffix,
      pending,
      campaigns,
      blockCampaigns,
      responsePadding,
    });

    if (campaign) {
      return campaign;
    }

    throw new Error("Unexpected synthetic upstream operation.");
  };

  return { calls, pending, fetchImpl };
};
