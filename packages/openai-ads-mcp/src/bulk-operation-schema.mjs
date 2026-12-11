import { identifier, idempotency, list, object, text } from "./operation-schema-builders.mjs";

const bulkCreateStatus = { type: "string", enum: ["active", "paused"] };
const bulkUpdateStatus = { type: "string", enum: ["active", "paused", "archived"] };
const micros = { type: "integer", minimum: 1, maximum: Number.MAX_SAFE_INTEGER };
const name = { type: "string", minLength: 3, maxLength: 1000, pattern: "\\S" };

const bulkCreative = object(
  {
    title: { type: "string", minLength: 3, maxLength: 50 },
    body: { type: "string", maxLength: 100 },
    target_url: { type: "string", format: "uri", maxLength: 2048 },
    file_id: identifier,
  },
  ["title", "body", "target_url", "file_id"],
);

const bulkInputs = {
  "campaign.create": object(
    {
      name,
      max_budget_micros: { ...micros, minimum: 1_000_000 },
      billing_event_type: { type: "string", enum: ["click", "impression"] },
      budget_type: { type: "string", enum: ["daily", "lifetime"] },
      status: bulkCreateStatus,
      target_countries: list(text(2), 250),
      location_ids: list(identifier, 2500),
    },
    ["name", "max_budget_micros"],
  ),
  "campaign.update": object({
    name,
    description: text(65_536),
    status: bulkUpdateStatus,
    max_budget_micros: { ...micros, minimum: 1_000_000 },
    budget_type: { type: "string", enum: ["daily", "lifetime"] },
    start_time: { type: "integer", minimum: 946_684_800, maximum: 4_102_444_800 },
    end_time: { type: "integer", minimum: 946_684_800, maximum: 4_102_444_800 },
    location_ids: list(identifier, 2500),
  }),
  "ad_group.create": object(
    {
      campaign_idempotency_key: idempotency,
      name,
      context_hints: list(text(), 2000),
      exclusion_hints: list(text(), 2000),
      max_bid_micros: micros,
      max_cpm_bid_micros: micros,
      status: bulkCreateStatus,
    },
    ["campaign_idempotency_key", "name"],
  ),
  "ad_group.update": object({
    name,
    description: text(65_536),
    context_hints: list(text(), 2000),
    exclusion_hints: list(text(), 2000),
    max_bid_micros: micros,
    max_cpm_bid_micros: micros,
    status: bulkUpdateStatus,
  }),
  "ad.create": object(
    {
      campaign_idempotency_key: idempotency,
      ad_group_idempotency_key: idempotency,
      title: bulkCreative.properties.title,
      body: bulkCreative.properties.body,
      target_url: bulkCreative.properties.target_url,
      source_image_url: bulkCreative.properties.target_url,
      status: bulkCreateStatus,
    },
    [
      "campaign_idempotency_key",
      "ad_group_idempotency_key",
      "title",
      "body",
      "target_url",
      "source_image_url",
    ],
  ),
  "ad.update": object({ name, status: bulkUpdateStatus, creative: bulkCreative }),
};

export const bulkOperations = {
  anyOf: Object.entries(bulkInputs).map(([type, input]) =>
    object(
      {
        operation_id: identifier,
        type: { type: "string", const: type },
        ...(type.endsWith(".create")
          ? { idempotency_key: idempotency }
          : { target_resource_id: identifier }),
        input,
      },
      [
        "operation_id",
        "type",
        type.endsWith(".create") ? "idempotency_key" : "target_resource_id",
        "input",
      ],
    ),
  ),
};
