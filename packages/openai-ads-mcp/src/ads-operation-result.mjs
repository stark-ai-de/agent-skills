import { pagination } from "./ads-pagination.mjs";
import { readBack, verificationTarget } from "./ads-readback.mjs";

const checkDeltaAcceptance = (operation, result, { ErrorType, redact }) => {
  if (operation.name !== "ads_update_feed_products" || result.data.accepted === true) {
    return;
  }

  if (result.data.accepted === false) {
    throw new ErrorType(
      "upstream_rejected",
      "The Ads API did not accept the Delta update. Inspect the feed before submitting another update.",
      { status: result.status, details: redact(result.data) },
    );
  }

  throw new ErrorType(
    "invalid_response",
    "The Ads API did not return a valid Delta acceptance result. Inspect feed state before any retry.",
    { status: result.status, uncertain: true },
  );
};

const validCredential = (credential) => {
  const url = credential?.url;

  return url !== Object(url) && url === String(url) && credential.expiresAt !== undefined;
};

const storeCredential = async (operation, value, credentialSink, ErrorType) => {
  try {
    const credential = await credentialSink({ operation: operation.name, value });

    if (!validCredential(credential)) {
      throw new Error("Invalid credential handoff");
    }

    return credential;
  } catch {
    throw new ErrorType(
      "credential_storage_failed",
      "The API may have issued or rotated credentials, but secure delivery failed. Do not repeat automatically; reconcile in Ads Manager.",
      { uncertain: true },
    );
  }
};

const isPending = (operation, data, status) =>
  status === 202 ||
  data.accepted === true ||
  ["pending", "processing", "in_progress"].includes(data.status) ||
  (operation.name === "ads_create_audience" &&
    ["upload_pending", "rockset_ingest_pending", "publishing"].includes(data.status));

const fallbackStatus = (operation, pending) => {
  if (operation.credential) {
    return "securely_stored";
  }

  if (operation.readOnly) {
    return "read";
  }

  return pending ? "pending" : "api_response_only";
};

const outcome = (operation, pending) => {
  if (operation.readOnly) {
    return "read";
  }

  return pending ? "accepted" : "api_returned_success";
};

const verificationFor = ({ operation, args, result, body }, pending, context) => {
  if (!operation.readOnly && !pending) {
    const target = verificationTarget(operation, args, result.data, body);

    if (target) {
      return readBack(target, context);
    }
  }

  return { status: fallbackStatus(operation, pending) };
};

export const createOperationFinisher = (context) => async (input) => {
  const { operation, args, result, uploadDetails, credentialSink, account } = input;

  checkDeltaAcceptance(operation, result, context);

  const credential = operation.credential
    ? await storeCredential(operation, result.data, credentialSink, context.ErrorType)
    : undefined;

  // Unknown credential fields also remain exclusively in the encrypted sink.
  const data = operation.credential
    ? { credential_provisioned: true, operation: operation.name }
    : context.redact(result.data);

  const pending = isPending(operation, data, result.status);
  const verification = await verificationFor(input, pending, context);
  const page = pagination(operation, data, args);

  const output = {
    account,
    outcome: outcome(operation, pending),
    data: uploadDetails ? { ...data, ...uploadDetails } : data,
    verification,
  };

  if (page) {
    output.pagination = page;
  }

  if (credential) {
    output.credential = credential;
  }

  return output;
};
