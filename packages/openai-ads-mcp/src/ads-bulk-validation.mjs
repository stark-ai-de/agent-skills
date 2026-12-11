const indexOperation = (item, { ids, keys, targets }) => {
  if (ids.has(item.operation_id)) {
    return "Bulk operation IDs must be unique.";
  }

  ids.add(item.operation_id);

  if (item.type.endsWith(".create")) {
    if (keys.has(item.idempotency_key)) {
      return "Bulk create idempotency keys must be unique.";
    }

    keys.set(item.idempotency_key, item);
  } else {
    const target = `${item.type}:${item.target_resource_id}`;

    if (targets.has(target) || Object.keys(item.input).length === 0) {
      return "Each bulk update target must occur once and include a changed field.";
    }

    targets.add(target);
  }

  return null;
};

const itemIssue = (item, state) => {
  if (Buffer.byteLength(JSON.stringify(item)) > 512 * 1024) {
    return "A serialized bulk operation cannot exceed 512 KiB.";
  }

  const indexIssue = indexOperation(item, state);

  if (indexIssue) {
    return indexIssue;
  }

  return item.input.max_bid_micros !== undefined && item.input.max_cpm_bid_micros !== undefined
    ? "Choose one bid matching the parent campaign billing event."
    : null;
};

const parentIssue = (item, keys) => {
  if (
    ["ad_group.create", "ad.create"].includes(item.type) &&
    keys.get(item.input.campaign_idempotency_key)?.type !== "campaign.create"
  ) {
    return "Bulk creates must reference a campaign.create in this job.";
  }

  if (item.type !== "ad.create") {
    return null;
  }

  const parent = keys.get(item.input.ad_group_idempotency_key);

  return parent?.type !== "ad_group.create" ||
    parent.input.campaign_idempotency_key !== item.input.campaign_idempotency_key
    ? "Bulk ad parent references must point to the same campaign."
    : null;
};

export const bulkJobIssue = ({ operations }) => {
  const state = { ids: new Set(), keys: new Map(), targets: new Set() };

  for (const item of operations) {
    const issue = itemIssue(item, state);

    if (issue) {
      return issue;
    }
  }

  for (const item of operations) {
    const issue = parentIssue(item, state.keys);

    if (issue) {
      return issue;
    }
  }

  return null;
};
