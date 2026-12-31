import { READING_TIME_SYNC_KEY } from "./constant";
import { prisma } from "@/lib/prisma";
import { unstable_cache } from "next/cache";

import { readingDate, readingYearStart } from "./calendar";
import { toShelfBook, type ShelfBook } from "./shelf-book";

// The gateway's per-year reading profile covers 2021 onward (see syncReadingProfile).
const REPORT_START_YEAR = 2021;

type ReadingSummaryRow = {
  id: string;
  readingSeconds: number;
};

type ReadingSummaryResult = {
  summarys: ReadingSummaryRow[];
  lastSyncTime: string;
};

export const getRecentBooks = unstable_cache(
  async () => {
    try {
      const bookShelf = await prisma.wRBookShelt.findMany({
        orderBy: {
          readUpdateTime: "desc",
        },
        take: 8,
      });
      return bookShelf;
    } catch (e) {
      console.error(e);
      return [];
    }
  },
  ["wereader-recent-books"],
  { revalidate: 300, tags: ["wereader"] },
);

export const getAllBooks = unstable_cache(
  async () => {
    try {
      const bookShelf = await prisma.wRBookShelt.findMany({
        orderBy: {
          readUpdateTime: "desc",
        },
      });
      return bookShelf;
    } catch (e) {
      console.error(e);
      return [];
    }
  },
  ["wereader-all-books"],
  { revalidate: 300, tags: ["wereader"] },
);

export const getReadingSummary = unstable_cache(
  async (): Promise<ReadingSummaryResult> => {
    try {
      const summarys = await prisma.wRReadingSummary.findMany({
        orderBy: {
          id: "asc",
        },
      });
      const result = await prisma.wRMeta.findUnique({
        where: {
          keyName: READING_TIME_SYNC_KEY,
        },
      });
      const lastSyncTime = result?.keyValue ?? "0";
      return { summarys, lastSyncTime };
    } catch (e) {
      console.error(e);
      return { summarys: [], lastSyncTime: "0" };
    }
  },
  ["wereader-summary"],
  { revalidate: 600, tags: ["wereader"] },
);

const buildSummaryFromBooksByYear = async (year: number, fallbackSyncTime = 0) => {
  const firstDayUnix = readingYearStart(year).unix();
  const nextYearFirstDayUnix = readingYearStart(year + 1).unix();

  const books = await prisma.wRBookShelt.findMany({
    select: {
      readUpdateTime: true,
      readProgress: true,
    },
  });

  const dayMap = new Map<string, number>();
  let lastSyncTime = 0;

  books.forEach(book => {
    const progress = (book.readProgress ?? {}) as {
      updateTime?: number | string;
      readingTime?: number | string;
    };
    const updateTime =
      Number(progress.updateTime) > 0 ? Number(progress.updateTime) : Number(book.readUpdateTime);

    if (!Number.isFinite(updateTime) || updateTime <= 0) return;
    if (updateTime < firstDayUnix || updateTime >= nextYearFirstDayUnix) return;

    const readingSeconds = Number(progress.readingTime) || 0;
    const dayId = String(readingDate(updateTime).startOf("day").unix());
    dayMap.set(dayId, (dayMap.get(dayId) || 0) + Math.max(0, readingSeconds));
    lastSyncTime = Math.max(lastSyncTime, updateTime);
  });

  const yearSummary = Array.from(dayMap.entries())
    .map(([id, readingSeconds]) => ({ id, readingSeconds }))
    .sort((a, b) => Number(a.id) - Number(b.id));

  return {
    yearSummary,
    lastSyncTime: String(Math.max(lastSyncTime, fallbackSyncTime) || 0),
    estimated: true,
  };
};

export type ReadingProfileCategory = {
  title: string;
  parentTitle: string;
  readingTime: number;
  readingCount: number;
};

export type ReadingProfile = {
  totalReadTime: number;
  readDays: number;
  dayAverageReadTime: number;
  compare: number | null;
  preferCategory: ReadingProfileCategory[];
  preferTime: number[];
  preferTimeWord: string;
  preferAuthor: { name: string; count: number; readTime: string }[];
  preferPublisher: { name: string; count: number }[];
  readRate: number | null;
  wrReadTime: number;
  wrListenTime: number;
  readStat: { stat: string; counts: string }[];
  registTime: number;
  medalsCount: number;
  readCount: number | null;
  finishedCount: number | null;
  readIds: string[];
  finishedIds: string[];
  readLongest: { bookId: string; title: string; author: string; readTime: number }[];
};

export const getReadingProfiles = unstable_cache(
  async (): Promise<Record<string, ReadingProfile>> => {
    try {
      const rows = await prisma.wRReadingProfile.findMany();
      const profiles: Record<string, ReadingProfile> = {};
      for (const row of rows) {
        profiles[row.id] = row.payload as unknown as ReadingProfile;
      }
      return profiles;
    } catch (e) {
      console.error(e);
      return {};
    }
  },
  ["wereader-profiles"],
  { revalidate: 600, tags: ["wereader"] },
);

export const getBookReadInfos = unstable_cache(
  async () => {
    try {
      return await prisma.wRBookReadInfo.findMany();
    } catch (e) {
      console.error(e);
      return [];
    }
  },
  ["wereader-read-info"],
  { revalidate: 600, tags: ["wereader"] },
);

export const getNotebooks = unstable_cache(
  async () => {
    try {
      return await prisma.wRNotebook.findMany();
    } catch (e) {
      console.error(e);
      return [];
    }
  },
  ["wereader-notebooks"],
  { revalidate: 600, tags: ["wereader"] },
);

export type YearTotal = {
  year: number;
  seconds: number;
  days: number;
  finishedCount: number | null;
};

export type ReadingReport = {
  year: number;
  yearSummary: ReadingSummaryRow[];
  lastSyncTime: string;
  estimated: boolean;
  profile: ReadingProfile | null;
  overall: ReadingProfile | null;
  yearTotals: YearTotal[];
  finishedBooks: ShelfBook[];
};

export async function getReadingReport(year: number): Promise<ReadingReport> {
  const base = await getReadingSummaryByYear(year);
  const [profiles, allSummary, books] = await Promise.all([
    getReadingProfiles(),
    getReadingSummary(),
    getAllBooks(),
  ]);

  const profile = profiles[String(year)] ?? null;
  const overall = profiles.overall ?? null;

  const totalsByYear = new Map<number, { seconds: number; days: number }>();
  for (const row of allSummary.summarys) {
    const rowYear = readingDate(Number(row.id)).year();
    const current = totalsByYear.get(rowYear) ?? { seconds: 0, days: 0 };
    current.seconds += row.readingSeconds;
    if (row.readingSeconds > 0) current.days += 1;
    totalsByYear.set(rowYear, current);
  }

  const yearTotals: YearTotal[] = Array.from(
    {
      length: Math.max(readingDate().year(), year, ...totalsByYear.keys()) - REPORT_START_YEAR + 1,
    },
    (_, index) => REPORT_START_YEAR + index,
  ).map(itemYear => {
    const value = totalsByYear.get(itemYear);
    return {
      year: itemYear,
      seconds: value?.seconds ?? 0,
      days: value?.days ?? 0,
      finishedCount: profiles[String(itemYear)]?.finishedCount ?? null,
    };
  });

  const finishedIds = new Set(profile?.finishedIds ?? []);
  const finishedBooks = books
    .filter(book => finishedIds.has(book.bookId))
    .map(book => toShelfBook(book));

  return {
    year,
    yearSummary: base.yearSummary,
    lastSyncTime: base.lastSyncTime,
    estimated: base.estimated,
    profile,
    overall,
    yearTotals,
    finishedBooks,
  };
}

export async function getReadingSummaryByYear(year: number) {
  const firstDay = readingYearStart(year).unix();
  const nextYearFirstDay = readingYearStart(year + 1).unix();
  const { summarys, lastSyncTime } = await getReadingSummary();
  const yearSummary = summarys.filter(summary => {
    const id = Number(summary.id);
    return id >= firstDay && id < nextYearFirstDay;
  });

  if (yearSummary.length > 0) {
    return { yearSummary, lastSyncTime, estimated: false };
  }

  return await buildSummaryFromBooksByYear(year, Number(lastSyncTime) || 0);
}
