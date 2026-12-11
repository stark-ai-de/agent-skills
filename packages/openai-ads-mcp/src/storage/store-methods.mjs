import { createHandoffStore } from "./store-handoffs.mjs";
import { createBrowserSessionStore } from "./store-browser-sessions.mjs";
import { createAuthorizationCodeStore } from "./store-codes.mjs";
import { createTokenStore } from "./store-tokens.mjs";
import { createFlowStore } from "./store-flows.mjs";
import { createStorePruner } from "./store-prune.mjs";
import { createStoreLimits } from "./store-limits.mjs";

export const storeMethods = (context) => ({
  ...createFlowStore({
    ...context,
    flowTtl: context.ttl.flow,
  }),
  ...createAuthorizationCodeStore(context),
  ...createTokenStore(context),
  ...createBrowserSessionStore(context),
  ...createHandoffStore({
    ...context,
    handoffTtl: context.ttl.handoff,
  }),
  ...createStoreLimits(context),
  prune: createStorePruner(context),
});
