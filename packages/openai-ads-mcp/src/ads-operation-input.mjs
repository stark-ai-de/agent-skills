import { mergeFields, writableTargeting } from "./ads-targeting.mjs";

const operationPath = (operation, args) =>
  operation.path.replaceAll(/\{(?<field>[^}]+)\}/gu, (_, field) => encodeURIComponent(args[field]));

const operationQuery = (operation, args, timezone, checkReportRange) => {
  const query = args.query ? structuredClone(args.query) : undefined;

  if (operation.name.endsWith("_insights") && operation.method === "GET") {
    query.time_ranges = query.time_ranges.map((range) => checkReportRange(range, timezone));
  }

  return query;
};

const operationBody = (operation, args, timezone, conversionRange) => {
  const body = args.body ? structuredClone(args.body) : undefined;

  if (operation.name === "ads_get_conversion_insights") {
    body.time_ranges = body.time_ranges.map((range) => conversionRange(range, timezone));
  }

  return body;
};

const campaignTargeting = async (targeting, { operation, args, path }, { request, ErrorType }) => {
  const { data: current } = await request("GET", path);

  if (current.id !== args.campaign_id) {
    throw new ErrorType(
      "targeting_merge_unverified",
      "The campaign read did not match the requested campaign. Inspect it before editing targeting.",
    );
  }

  const merged = mergeFields(writableTargeting(current.targeting), targeting);
  // Provider-added read-only fields are never copied into a write request.
  const allowed = operation.schema.shape.body.shape.targeting.safeParse(merged);

  if (!allowed.success) {
    throw new ErrorType(
      "targeting_merge_unverified",
      "Current targeting cannot be safely merged with the pinned write schema. Inspect the account and current API contract before replacing targeting.",
    );
  }

  return allowed.data;
};

const upload = (args, ErrorType) => {
  const { content_base64: encoded, filename, mimetype } = args;
  const bytes = Buffer.from(encoded, "base64");

  if (!bytes.length || bytes.length > 2 * 1024 * 1024 || bytes.toString("base64") !== encoded) {
    throw new ErrorType(
      "invalid_arguments",
      "Audience content must be canonical base64 containing at most 2 MiB.",
    );
  }

  const body = new FormData();

  body.set("purpose", "custom_audience");
  body.set("file", new Blob([bytes], { type: mimetype }), filename);

  return { body, uploadDetails: { filename, mimetype, file_size: bytes.length } };
};

export const createOperationPreparer =
  (context) =>
  async (operation, args, { timezone }) => {
    const { checkReportRange, conversionRange, ErrorType } = context;
    const path = operationPath(operation, args);
    const query = operationQuery(operation, args, timezone, checkReportRange);
    const body = operationBody(operation, args, timezone, conversionRange);

    if (operation.name === "ads_update_campaign" && body.targeting && !args.replace_targeting) {
      body.targeting = await campaignTargeting(body.targeting, { operation, args, path }, context);
    }

    if (operation.name === "ads_upload_audience_file") {
      return { path, query, ...upload(args, ErrorType) };
    }

    return { path, query, body };
  };
