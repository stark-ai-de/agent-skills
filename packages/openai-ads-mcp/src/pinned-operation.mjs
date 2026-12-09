import snapshot from "../references/advertiser-contract.json" with { type: "json" };

import { identifier, idempotency, list, object, text } from "./operation-schema-builders.mjs";
import { resolveContractSchema } from "./resolve-contract-schema.mjs";

const readonlyPost = new Set(["ads_query_feed_products", "ads_get_conversion_insights"]);
const credentials = new Set(["ads_create_conversion_key", "ads_configure_feed_sftp_access"]);

const descriptions = {
  ads_get_account:
    "Identify the connected Ads account and its currency/timezone. No caller-supplied key or account switching.",
  ads_update_campaign:
    "Update only authorized campaign fields. Targeting is merged with current targeting by default; replace_targeting=true explicitly replaces it. Budget amounts are integer currency micros.",
  ads_update_feed_settings:
    "Update feed settings. is_full_refresh=true makes omitted products disappear on later full SFTP uploads; only enable for explicitly authorized replacement behavior.",
  ads_update_feed_products:
    "Apply Delta updates to existing product/variant IDs: title, price, availability only. Prices use currency minor units. accepted=true is not propagation or serving; inspect products afterward.",
  ads_configure_feed_sftp_access:
    "Create or replace feed SFTP credentials. Password mode rotates the existing password. Requires a configured secure credential destination; returns a protected browser handoff, never a password.",
  ads_create_conversion_key:
    "Create a separate Conversions API key only when explicitly authorized. Requires a configured secure credential destination; returns a protected browser handoff, never the key.",
  ads_create_pixel:
    "Create a conversion pixel. The returned resource id is for event-setting source_ids; pixel_id is the browser instrumentation identifier.",
  ads_upload_image_url:
    "Upload a creative by public HTTPS image URL through OpenAI. This performs an upload and requires explicit authorization. The MCP service never fetches the URL itself.",
  ads_get_conversion_insights:
    "Read conversion totals and optional attributed events. Provide exactly one unix_range with an exclusive end spanning full days in the verified account timezone, at most 365 days. Unlike GET date_range reports, the end is exclusive. This endpoint does not paginate: reduce/split a report that exceeds its response limits.",
};

const epoch = {
  anyOf: [
    { type: "integer", minimum: 0, maximum: 4_102_444_800 },
    { type: "string", pattern: "^[0-9]{1,10}$", maxLength: 10 },
  ],
};

const unixRange = object(
  { type: { type: "string", const: "unix_range" }, start: epoch, end: epoch },
  ["type", "start", "end"],
);

const dateRange = object(
  {
    type: { type: "string", const: "date_range" },
    since: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
    until: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
    timezone: text(100),
  },
  ["type", "since", "until"],
);

const hourRange = object(
  {
    type: { type: "string", const: "hour_range" },
    since: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}T\\d{2}$" },
    until: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}T\\d{2}$" },
    timezone: text(100),
  },
  ["type", "since", "until"],
);

const amendInsightQuery = (properties) => {
  properties.query.properties.time_ranges = {
    ...list({ anyOf: [dateRange, hourRange, unixRange] }, 1),
    minItems: 1,
  };
  properties.query.properties.fields.minItems = 1;
  properties.query.properties.filters = list(
    object(
      {
        field: text(256),
        operator: { type: "string", enum: ["IN", "GREATER_THAN", "LESS_THAN"] },
        value: { anyOf: [list({ type: "string", maxLength: 1000 }, 1000), { type: "number" }] },
      },
      ["field", "operator", "value"],
    ),
    100,
  );
  properties.query.properties.sort = list(
    object({ field: text(256), direction: { type: "string", enum: ["asc", "desc"] } }, [
      "field",
      "direction",
    ]),
    20,
  );
  properties.query.required = [...new Set([...properties.query.required, "time_ranges", "fields"])];
};

const amendProperties = (item, properties) => {
  if (item.name === "ads_get_conversion_insights") {
    properties.body.properties.time_ranges = { ...list(unixRange, 1), minItems: 1 };
  }

  if (item.name === "ads_merge_audiences") {
    properties.body.properties.custom_audience_ids.minItems = 2;
  }

  if (item.name === "ads_update_feed_settings") {
    properties.body.properties.is_full_refresh = { type: "boolean" };
  }

  if (item.name === "ads_update_campaign") {
    properties.replace_targeting = { type: "boolean", default: false };
  }

  if (item.name === "ads_upload_image_url") {
    properties.body = object(
      {
        image_url: { type: "string", format: "uri", maxLength: 2048 },
        purpose: resolveContractSchema(snapshot.schemas.UploadImagePurposeParam),
      },
      ["image_url"],
    );
  }
};

const addParameter = (state, parameter) => {
  if (parameter.in === "path") {
    state.properties[parameter.name] = identifier;
    state.required.push(parameter.name);

    return;
  }

  if (parameter.in === "query") {
    state.queryProperties[parameter.name] = resolveContractSchema(parameter.schema);

    if (parameter.required) {
      state.requiredQuery.push(parameter.name);
    }

    return;
  }

  if (parameter.name === "Idempotency-Key") {
    state.properties.idempotency_key = idempotency;
    // Require the optional API protection for supported creates as a service contract.
    state.required.push("idempotency_key");
    state.idempotent = true;
  }
};

const describeOperation = (item, readOnly) => {
  let description = descriptions[item.name] ?? item.name.replace(/^ads_/u, "").replaceAll("_", " ");

  if (item.name.endsWith("_insights") && item.method === "GET") {
    description +=
      ". GET date_range since/until are inclusive. Defaults each range to the verified account timezone. Spend is in major currency units; use canonical fields such as campaign.clicks and campaign.spend. Follow returned pagination.";
  }

  if (item.path.startsWith("/custom_audiences")) {
    description +=
      ". Custom audiences are unavailable for EEA/Switzerland targeting; require first-party data rights, intended-use eligibility, and explicit membership-change authorization. Processing is asynchronous; inspect the operation result.";
  }

  if (!readOnly) {
    description +=
      " Requires user authorization for the exact operation, target and fields. Do not automatically retry an uncertain result.";
  }

  return description;
};

const collectParameters = (item, readOnly) => {
  const accountLookup = item.name === "ads_get_account";

  const state = {
    properties: accountLookup ? {} : { expected_account_id: identifier },
    required: accountLookup ? [] : ["expected_account_id"],
    queryProperties: {},
    requiredQuery: [],
    idempotent: readOnly,
  };

  for (const parameter of item.parameters) {
    addParameter(state, parameter);
  }

  return state;
};

export const makeOperation = (item) => {
  const readOnly = item.method === "GET" || readonlyPost.has(item.name);

  const { properties, required, queryProperties, requiredQuery, idempotent } = collectParameters(
    item,
    readOnly,
  );

  if (Object.keys(queryProperties).length) {
    properties.query = object(queryProperties, requiredQuery);

    if (requiredQuery.length) {
      required.push("query");
    }
  }

  if (item.body) {
    properties.body = resolveContractSchema(item.body);
    required.push("body");
  }

  if (item.name.endsWith("_insights") && item.method === "GET") {
    amendInsightQuery(properties);
    required.push("query");
  }

  amendProperties(item, properties);

  return {
    ...item,
    description: describeOperation(item, readOnly),
    readOnly,
    credential: credentials.has(item.name),
    inputSchema: object(properties, [...new Set(required)]),
    annotations: {
      readOnlyHint: readOnly,
      destructiveHint: !readOnly,
      idempotentHint: idempotent,
      openWorldHint: true,
    },
  };
};
