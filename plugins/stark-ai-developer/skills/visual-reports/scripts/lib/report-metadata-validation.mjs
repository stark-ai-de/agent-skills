const validateHeader = function validateHeader(report, { assert, ids, text, styles }) {
  ids([report], "report");
  text(report.title, "title");
  text(report.takeaway, "takeaway");
  assert(
    ["lookup", "decide", "execute", "understand"].includes(report.goal),
    "Invalid reader goal",
  );
  assert(styles.includes(report.style ?? "current"), "Invalid style");

  if (report.presentation !== undefined) {
    assert(
      ["slides", "reading", ...(report.schemaVersion === 2 ? ["topics"] : [])].includes(
        report.presentation,
      ),
      "Invalid presentation start mode",
    );
  }
};

const validateReaderStatus = function validateReaderStatus(report, { assert, object, text }) {
  if (report.readerStatus !== undefined) {
    object(report.readerStatus, "readerStatus");
    assert(
      Object.keys(report.readerStatus).every((key) => ["state", "condition"].includes(key)),
      "Unsupported readerStatus field",
    );
    const { state, condition } = report.readerStatus;
    assert(
      ["information", "completed", "action-required", "conditional"].includes(state),
      "Invalid readerStatus.state",
    );

    if (["information", "completed"].includes(state)) {
      assert(report.nextAction === undefined, "Summary readerStatus cannot require a nextAction");
    } else {
      text(report.nextAction, "readerStatus.nextAction");
    }

    if (state === "conditional") {
      text(condition, "readerStatus.condition");
    } else {
      assert(condition === undefined, "Only conditional readerStatus accepts a condition");
    }
  }
};

const validateSources = function validateSources(
  report,
  { assert, ids, text, list, safeUrl, states },
) {
  list(report.sources, "sources", true);
  const known = ids(report.sources, "sources");

  for (const source of report.sources) {
    text(source.label, "source.label");
    assert(states.includes(source.state), "Invalid source state");

    if (source.url !== undefined) {
      assert(safeUrl(source.url), "Unsafe source URL");
    }

    if (source.asOf !== undefined) {
      text(source.asOf, "source.asOf");
    }
  }

  return known;
};

const validateTopics = function validateTopics(
  report,
  { assert, ids, text, object, strings, list },
) {
  if (report.topics !== undefined) {
    assert(report.schemaVersion === 2, "topics require schemaVersion 2");
    list(report.topics, "topics");
    ids(report.topics, "topics");

    for (const topic of report.topics) {
      object(topic, "topic");
      text(topic.title, "topic.title");

      if (topic.shortTitle !== undefined) {
        text(topic.shortTitle, "topic.shortTitle");
      }

      strings(topic.sectionIds, "topic.sectionIds");
    }

    assert(
      JSON.stringify(report.topics.flatMap((topic) => topic.sectionIds)) ===
        JSON.stringify(report.sections.map((section) => section.id)),
      "topics must contain each section exactly once and preserve section order",
    );
  }
};

export const validateReportMetadata = function validateReportMetadata(report, context) {
  const { strings, list, ids } = context;

  validateHeader(report, context);
  validateReaderStatus(report, context);
  strings(report.criticalCaveats, "criticalCaveats", true);

  const known = validateSources(report, context);

  list(report.sections, "sections");
  ids(report.sections, "sections");
  validateTopics(report, context);

  return known;
};
