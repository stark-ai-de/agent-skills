import { createApplication } from "../../src/http.mjs";
import { fixture } from "./integration.mjs";
import { connect } from "./integration-auth.mjs";
import { rpc } from "./integration-rpc.mjs";

const readbackState = (fetchImpl) => {
  const readingBack = Promise.withResolvers();
  const resume = Promise.withResolvers();
  let campaign = { id: "campaign_a", targeting: { locations: { countries: ["US"] } } };
  let writes = 0;

  const fetchCampaign = async (url, init) => {
    if (url.pathname !== "/v1/campaigns/campaign_a") {
      return fetchImpl(url, init);
    }

    if (init.method !== "GET") {
      writes += 1;
      campaign = { ...campaign, ...JSON.parse(init.body) };
    } else if (writes === 1) {
      readingBack.resolve();
      await resume.promise;
    }

    return Response.json(campaign);
  };

  return {
    readingBack,
    resume,
    fetchCampaign,
    get campaign() {
      return campaign;
    },
    get writes() {
      return writes;
    },
  };
};

export const targetingFixture = async (t) => {
  const { application, database, config, fetchImpl } = await fixture(t);
  const first = await connect(application, "synthetic-advertiser-key-a");
  const second = await connect(application, "synthetic-advertiser-key-a");
  const state = readbackState(fetchImpl);

  const peers = await Promise.all(
    [1, 2].map(async () =>
      createApplication({
        config,
        store: await database.openStore(),
        fetchImpl: state.fetchCampaign,
      }),
    ),
  );

  t.after(() => Promise.all(peers.map((peer) => peer.close())));

  const update = async (peer, session, targeting, replace_targeting = false) => {
    const {
      result: { structuredContent },
    } = await rpc(peer, session.access_token, "tools/call", {
      name: "ads_update_campaign",
      arguments: {
        expected_account_id: "adacct_a",
        campaign_id: state.campaign.id,
        replace_targeting,
        body: { targeting },
      },
    });

    return structuredContent;
  };

  return { peers, first, second, update, state };
};
