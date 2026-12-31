"use server";

import { getReadingReport, getReadingSummaryByYear } from "@/lib/wereader/wr-db";

export const readingSummaryAction = async (year: number) => {
  return await getReadingSummaryByYear(year);
};

export const readingReportAction = async (year: number) => {
  return await getReadingReport(year);
};
