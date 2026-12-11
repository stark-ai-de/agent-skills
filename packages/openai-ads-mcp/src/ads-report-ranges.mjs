const isCalendarBound = (value, hour) => {
  const stamp = new Date(hour ? `${value}:00:00Z` : `${value}T00:00:00Z`);

  return Number.isFinite(stamp.getTime()) && stamp.toISOString().slice(0, hour ? 13 : 10) === value;
};

const checkUnixRange = (range, invalid) => {
  if (Number(range.start) >= Number(range.end)) {
    throw invalid("Exclusive end must be later than start.");
  }

  return range;
};

const checkReportRange = (range, timezone, invalid) => {
  if (range.type === "unix_range") {
    return checkUnixRange(range, invalid);
  }

  for (const bound of ["since", "until"]) {
    if (!isCalendarBound(range[bound], range.type === "hour_range")) {
      throw invalid("Report bounds must be valid calendar dates or hours.");
    }
  }

  if (range.until < range.since) {
    throw invalid("Inclusive until must be on or after since.");
  }

  const timeZone = range.timezone ?? timezone;

  try {
    Intl.DateTimeFormat("en", { timeZone });
  } catch {
    throw invalid("Report timezone is not supported.");
  }

  return { ...range, timezone: timeZone };
};

const accountLocalDay = (formatter, stamp, invalid) => {
  const parts = Object.fromEntries(
    formatter.formatToParts(new Date(stamp * 1000)).map(({ type, value }) => [type, value]),
  );

  if (parts.hour !== "00" || parts.minute !== "00" || parts.second !== "00") {
    throw invalid("Conversion report bounds must be full days in the account timezone.");
  }

  return Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day));
};

const conversionRange = (range, timezone, invalid) => {
  checkReportRange(range, timezone, invalid);

  const start = Number(range.start);
  const end = Number(range.end);

  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  const firstDay = accountLocalDay(formatter, start, invalid);
  const lastDay = accountLocalDay(formatter, end, invalid);

  if ((lastDay - firstDay) / 86_400_000 > 365) {
    throw invalid("A conversion report can span at most 365 account-local days.");
  }

  return JSON.stringify({ type: "unix_range", start: String(start), end: String(end) });
};

export const createReportRangeChecks = (invalid) => ({
  checkReportRange: (range, timezone) => checkReportRange(range, timezone, invalid),
  conversionRange: (range, timezone) => conversionRange(range, timezone, invalid),
});
