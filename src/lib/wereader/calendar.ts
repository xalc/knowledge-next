import moment from "moment";

// WeRead's daily records and monthly requests use midnight in UTC+8.
export const readingDate = (seconds = Date.now() / 1000) => moment.unix(seconds).utcOffset(480);
export const readingYearStart = (year: number) => moment.utc([year, 0, 1]).utcOffset(480, true);

export function readingPeriod(year: number, lastSyncTime: number, now = Date.now() / 1000) {
  const cutoff = Math.min(
    lastSyncTime > 0 ? lastSyncTime : now,
    now,
    readingYearStart(year + 1).unix() - 1,
  );
  const days = cutoff < readingYearStart(year).unix() ? 0 : readingDate(cutoff).dayOfYear();
  return { cutoff, days };
}
