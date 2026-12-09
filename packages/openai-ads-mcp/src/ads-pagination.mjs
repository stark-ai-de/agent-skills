const directionalCursor = (data, rows, backward) => {
  if (backward) {
    const [first] = rows;

    return data.first_id ?? first?.id;
  }

  return data.last_id ?? data.next_cursor ?? rows.at(-1)?.id;
};

const nextCursor = (data, { bulk, backward, complete, more }) => {
  if (!complete || !more) {
    return null;
  }

  const rows = Array.isArray(data.data) ? data.data : [];
  const cursor = bulk ? rows.at(-1)?.operation_id : directionalCursor(data, rows, backward);

  return cursor ?? null;
};

const cursorParameter = (name, backward) => {
  if (name === "ads_list_audience_operations") {
    return "cursor";
  }

  return backward ? "before" : "after";
};

const paginationFields = (name, { more, complete, backward }, next) => {
  const result = {
    complete: complete && !more,
    snapshot_complete: complete,
    has_more: more,
    next_after: backward ? null : next,
  };

  if (backward) {
    result.next_before = next;
  }

  result.cursor_parameter = cursorParameter(name, backward);

  if (more && complete && !next) {
    result.warning =
      "The response has more results without a usable cursor; do not claim the list is complete.";
  }

  return result;
};

export const pagination = ({ name }, data, args) => {
  const more = data?.has_more;

  if (more !== true && more !== false) {
    return;
  }

  const bulk = name === "ads_list_bulk_operations";

  const state = {
    more,
    bulk,
    complete: !bulk || data.complete === true,
    backward: Boolean(args.query?.before),
  };

  return paginationFields(name, state, nextCursor(data, state));
};
