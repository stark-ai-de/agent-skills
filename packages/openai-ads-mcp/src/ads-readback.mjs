export const identityPattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,255}$/u;

const resources = [
  ["campaign", "campaigns", "campaign_id"],
  ["ad_group", "ad_groups", "ad_group_id"],
  ["ad", "ads", "ad_id"],
  ["audience", "custom_audiences", "custom_audience_id"],
];

const actions = ["create", "update", "activate", "pause", "archive"];

const verification = new Map(
  resources.flatMap(([kind, collection, idField]) =>
    actions.map((action) => [`ads_${action}_${kind}`, { action, kind, collection, idField }]),
  ),
);

const statusByAction = new Map([
  ["activate", "active"],
  ["pause", "paused"],
  ["archive", "archived"],
]);

const expectedResource = ({ action, kind }, body) => {
  if (action === "create" && kind === "audience") {
    return { ...body, status: "ready" };
  }

  const status = statusByAction.get(action);

  return status ? { status } : body;
};

const resourcePath = (collection, id) =>
  id !== Object(id) && id === String(id) && identityPattern.test(id)
    ? `/${collection}/${id}`
    : null;

export const verificationTarget = (operation, args, data, body) => {
  const resource = verification.get(operation.name);

  if (resource) {
    const id = args[resource.idField] ?? data.id;

    return {
      path: resourcePath(resource.collection, id),
      identity: { id },
      expected: expectedResource(resource, body),
    };
  }

  if (operation.name === "ads_update_feed_settings") {
    return {
      path: `/feeds/${args.feed_id}/settings`,
      identity: { feed_id: args.feed_id },
      expected: body,
    };
  }

  return null;
};

const isRecord = (value) => Object(value) === value && !Array.isArray(value);

const matchesArray = (actual, expected) =>
  Array.isArray(actual) &&
  actual.length === expected.length &&
  expected.every((value, index) => matchesRequested(actual[index], value));

export const matchesRequested = (actual, expected, exactObject = false) => {
  if (Array.isArray(expected)) {
    return matchesArray(actual, expected);
  }

  if (!isRecord(expected)) {
    return actual === expected;
  }

  if (!isRecord(actual)) {
    return false;
  }

  const entries = Object.entries(expected);

  if ((exactObject || entries.length === 0) && Object.keys(actual).length !== entries.length) {
    return false;
  }

  return entries.every(
    ([key, value]) =>
      Object.hasOwn(actual, key) &&
      matchesRequested(actual[key], value, exactObject || key === "targeting"),
  );
};

export const readBack = async (target, { request, redact, ErrorType }) => {
  try {
    if (!target.path) {
      throw new ErrorType("readback_identity_missing", "Write response lacked a usable ID.");
    }

    const { data: resource } = await request("GET", target.path);

    if (
      Object.keys(target.expected ?? {}).length === 0 ||
      !matchesRequested(resource, target.identity) ||
      !matchesRequested(resource, target.expected)
    ) {
      throw new ErrorType(
        "readback_mismatch",
        "The requested values could not be verified on the expected resource.",
      );
    }

    return { status: "read_back", resource: redact(resource) };
  } catch (error) {
    return {
      status: "unverified",
      error: error.code ?? "readback_failed",
      message:
        "The write returned success, but readback did not verify the requested state. Inspect state before retrying.",
    };
  }
};
