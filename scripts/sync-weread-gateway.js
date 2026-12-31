const { execFileSync } = require("node:child_process");
const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

const WEREAD_GATEWAY_URL = "https://i.weread.qq.com/api/agent/gateway";
const WEREAD_SKILL_VERSION = "1.0.7";
const DEFAULT_GATEWAY_TIMEOUT_MS = 20_000;
const BOOKS_SYNC_KEY = "lastSyncdBooksTime";
const READING_TIME_SYNC_KEY = "readingTime";
const REGISTER_TIME_KEY = "registerTime";
const READING_SUMMARY_START_YEAR = Number(process.env.WEREAD_SUMMARY_START_YEAR || 2021);
const READING_SUMMARY_END_YEAR = Number(
  process.env.WEREAD_SUMMARY_END_YEAR || currentReadingYear(),
);
const PROGRESS_CONCURRENCY = Number(process.env.WEREAD_PROGRESS_CONCURRENCY || 5);
const BOOK_UPSERT_CONCURRENCY = Number(process.env.WEREAD_BOOK_UPSERT_CONCURRENCY || 10);
const READINFO_CONCURRENCY = Number(process.env.WEREAD_READINFO_CONCURRENCY || 2);
const READINFO_DELAY_MS = Number(process.env.WEREAD_READINFO_DELAY_MS || 300);
const SYNC_SKIP = new Set(
  (process.env.WEREAD_SYNC_SKIP || "")
    .split(",")
    .map(item => item.trim())
    .filter(Boolean),
);
// FULL_SYNC=1 re-fetches everything (history backfill / rebuild). Default is incremental:
// only months, profile scopes, and books that actually changed since the last run.
const FULL_SYNC = /^(1|true|yes)$/i.test(process.env.WEREAD_FULL_SYNC || "");

// Book ids whose shelf readUpdateTime changed (or that are new) in this run's bookshelf step.
// null means the bookshelf step did not run, so read-info falls back to missing rows only.
let pendingReadInfoBookIds = null;

let cachedApiKey;

function readApiKeyFromLaunchctl() {
  if (process.platform !== "darwin") return "";
  try {
    return execFileSync("launchctl", ["getenv", "WEREAD_API_KEY"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
}

function getApiKey() {
  if (cachedApiKey) return cachedApiKey;

  cachedApiKey = (process.env.WEREAD_API_KEY || readApiKeyFromLaunchctl()).trim();
  if (!cachedApiKey) {
    throw new Error("WEREAD_API_KEY is not configured.");
  }
  return cachedApiKey;
}

function toNumber(value, fallback = 0) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

function toNumberOrNull(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
}

function currentReadingYear() {
  const year = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
  }).format(new Date());
  return Number(year);
}

function currentReadingYearMonth() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const pick = type => Number(parts.find(part => part.type === type).value);
  return { year: pick("year"), month: pick("month") };
}

// [N-1 months ..., current month] in Asia/Shanghai time. Crossing a year boundary (e.g. January)
// automatically reaches back to December of the previous year.
function recentReadingMonths(count = 2) {
  const { year, month } = currentReadingYearMonth();
  const months = [];
  let cursorYear = year;
  let cursorMonth = month;
  for (let index = 0; index < count; index += 1) {
    months.push({ year: cursorYear, month: cursorMonth });
    cursorMonth -= 1;
    if (cursorMonth === 0) {
      cursorMonth = 12;
      cursorYear -= 1;
    }
  }
  return months.reverse();
}

function readingSummaryTargets() {
  if (FULL_SYNC) {
    const targets = [];
    for (let year = READING_SUMMARY_START_YEAR; year <= READING_SUMMARY_END_YEAR; year += 1) {
      for (let month = 1; month <= 12; month += 1) {
        targets.push({ year, month });
      }
    }
    return targets;
  }
  return recentReadingMonths(2);
}

function readingProfileScopes() {
  const scopes = [{ id: "overall", payload: { mode: "overall" } }];
  if (FULL_SYNC) {
    for (let year = READING_SUMMARY_START_YEAR; year <= READING_SUMMARY_END_YEAR; year += 1) {
      scopes.push({ id: String(year), payload: { mode: "annually", baseTime: yearMidUnix(year) } });
    }
    return scopes;
  }
  const { year, month } = currentReadingYearMonth();
  // Past annual profiles are immutable; in January also refresh the closing year once more.
  const years = month === 1 ? [year - 1, year] : [year];
  for (const targetYear of years) {
    scopes.push({
      id: String(targetYear),
      payload: { mode: "annually", baseTime: yearMidUnix(targetYear) },
    });
  }
  return scopes;
}

function monthStartUnix(year, month) {
  const paddedMonth = String(month).padStart(2, "0");
  return Math.floor(new Date(`${year}-${paddedMonth}-01T00:00:00+08:00`).getTime() / 1000);
}

function yearMidUnix(year) {
  return Math.floor(new Date(`${year}-06-01T12:00:00+08:00`).getTime() / 1000);
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function isRateLimitError(error) {
  const message = error instanceof Error ? error.message : String(error);
  return /499|429|频率|too many requests/i.test(message);
}

async function callWeReadGatewayWithRetry(
  apiName,
  payload = {},
  { retries = 2, backoffMs = 2000 } = {},
) {
  let attempt = 0;
  for (;;) {
    try {
      return await callWeReadGateway(apiName, payload);
    } catch (error) {
      if (!isRateLimitError(error) || attempt >= retries) throw error;
      attempt += 1;
      await sleep(backoffMs * attempt);
    }
  }
}

function getGatewayTimeoutMs() {
  const configured = Number(process.env.WEREAD_GATEWAY_TIMEOUT_MS);
  return Number.isFinite(configured) && configured > 0 ? configured : DEFAULT_GATEWAY_TIMEOUT_MS;
}

async function callWeReadGateway(apiName, payload = {}) {
  const timeoutMs = getGatewayTimeoutMs();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  let response;
  let text;

  try {
    response = await fetch(WEREAD_GATEWAY_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${getApiKey()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        api_name: apiName,
        ...payload,
        skill_version: WEREAD_SKILL_VERSION,
      }),
      signal: controller.signal,
    });
    text = await response.text();
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error(`WeRead gateway request timed out after ${timeoutMs}ms: ${apiName}`);
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`WeRead gateway returned non-JSON response: HTTP ${response.status}`);
  }

  if (!response.ok) {
    throw new Error(
      `WeRead gateway request failed: HTTP ${response.status}, ${data.errmsg || response.statusText}`,
    );
  }

  if (data.upgrade_info) {
    const error = new Error(data.upgrade_info.message || "WeRead skill requires an upgrade.");
    error.name = "WeReadGatewayUpgradeError";
    error.upgradeRequired = true;
    throw error;
  }

  if (data.errcode !== undefined && Number(data.errcode) !== 0) {
    throw new Error(
      data.errmsg || data.errlog || `WeRead gateway returned errcode ${data.errcode}`,
    );
  }

  return data;
}

async function mapWithConcurrency(items, concurrency, mapper) {
  const results = [];
  let nextIndex = 0;
  const workerCount = Math.max(1, Math.min(concurrency, items.length));

  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (nextIndex < items.length) {
        const currentIndex = nextIndex;
        nextIndex += 1;
        results[currentIndex] = await mapper(items[currentIndex], currentIndex);
      }
    }),
  );

  return results;
}

function shouldRefreshProgress(book, existing) {
  if (FULL_SYNC) return true;
  if (!existing) return true;
  if (Number(existing.readUpdateTime || 0) !== Number(book.readUpdateTime || 0)) return true;
  if (!existing.readProgress) return true;
  // Refresh legacy rows that were synced before the gateway readingTime field was mapped.
  const existingProgress = existing.readProgress;
  if (
    !existingProgress ||
    !Number(existingProgress.readingTime) ||
    Number(existingProgress.readingTime) <= 0
  ) {
    return true;
  }
  return false;
}

function normalizeProgress(bookId, response) {
  if (!response.book) return null;
  return {
    id: bookId,
    bookId,
    progress: toNumber(response.book.progress),
    updateTime: toNumber(response.book.updateTime),
    readingTime: toNumber(response.book.readingTime ?? response.book.recordReadingTime),
  };
}

async function fetchProgressForBooks(books) {
  const progressByBookId = new Map();
  let failed = 0;
  let completed = 0;

  await mapWithConcurrency(books, PROGRESS_CONCURRENCY, async book => {
    try {
      const response = await callWeReadGateway("/book/getprogress", { bookId: book.bookId });
      const progress = normalizeProgress(book.bookId, response);
      if (progress) progressByBookId.set(book.bookId, progress);
    } catch (error) {
      failed += 1;
      const message = error instanceof Error ? error.message : String(error);
      console.log(
        `[sync][bookshelf(gateway)] progress failed for bookId=${book.bookId}: ${message}`,
      );
      if (error && error.upgradeRequired) throw error;
    } finally {
      completed += 1;
      if (books.length > 0 && (completed % 25 === 0 || completed === books.length)) {
        console.log(`[sync][bookshelf(gateway)] progress completed ${completed}/${books.length}`);
      }
    }
  });

  return { progressByBookId, failed };
}

function buildBookDocument(book, existing, progress) {
  return {
    id: book.bookId,
    bookId: book.bookId,
    title: book.title || "",
    author: book.author || "",
    translator: existing?.translator ?? null,
    cover: book.cover || "",
    publishTime: existing?.publishTime ?? null,
    category: book.category ?? null,
    categories: existing?.categories ?? null,
    lPushName: existing?.lPushName ?? null,
    readUpdateTime: toNumberOrNull(book.readUpdateTime),
    finishReading: toNumber(book.finishReading),
    readProgress: progress ?? existing?.readProgress ?? null,
  };
}

async function upsertBooks(books, existingByBookId, progressByBookId) {
  let created = 0;
  let updated = 0;
  let completed = 0;

  await mapWithConcurrency(books, BOOK_UPSERT_CONCURRENCY, async book => {
    try {
      const existing = existingByBookId.get(book.bookId);
      const doc = buildBookDocument(book, existing, progressByBookId.get(book.bookId));
      const updateData = {
        bookId: doc.bookId,
        title: doc.title,
        author: doc.author,
        translator: doc.translator,
        cover: doc.cover,
        publishTime: doc.publishTime,
        category: doc.category,
        categories: doc.categories,
        lPushName: doc.lPushName,
        readUpdateTime: doc.readUpdateTime,
        finishReading: doc.finishReading,
        readProgress: doc.readProgress,
      };

      if (existing) {
        updated += 1;
      } else {
        created += 1;
      }

      await prisma.wRBookShelt.upsert({
        where: { id: doc.id },
        update: updateData,
        create: doc,
      });
    } finally {
      completed += 1;
      if (books.length > 0 && (completed % 50 === 0 || completed === books.length)) {
        console.log(`[sync][bookshelf(gateway)] upsert completed ${completed}/${books.length}`);
      }
    }
  });

  return { created, updated };
}

async function syncBookshelf() {
  const shelf = await callWeReadGateway("/shelf/sync");
  if (!Array.isArray(shelf.books)) {
    throw new Error("Invalid gateway shelf response: books is missing.");
  }

  const books = shelf.books.filter(book => book && book.bookId);
  const albumCount = Array.isArray(shelf.albums) ? shelf.albums.length : 0;
  const hasMp = Boolean(shelf.mp);
  const existingBooks = await prisma.wRBookShelt.findMany({
    select: {
      id: true,
      bookId: true,
      translator: true,
      publishTime: true,
      categories: true,
      lPushName: true,
      readUpdateTime: true,
      finishReading: true,
      readProgress: true,
    },
  });
  const existingByBookId = new Map(existingBooks.map(book => [book.bookId, book]));
  const progressTargets = books.filter(book =>
    shouldRefreshProgress(book, existingByBookId.get(book.bookId)),
  );
  pendingReadInfoBookIds = new Set(
    books
      .filter(book => {
        if (FULL_SYNC) return true;
        const existing = existingByBookId.get(book.bookId);
        if (!existing) return true;
        return Number(existing.readUpdateTime || 0) !== Number(book.readUpdateTime || 0);
      })
      .map(book => book.bookId),
  );

  console.log(
    `[sync][bookshelf(gateway)] visible books=${books.length}, albums=${albumCount}, mp=${hasMp ? 1 : 0}, progressTargets=${progressTargets.length}, readInfoDirty=${pendingReadInfoBookIds.size}`,
  );

  const { progressByBookId, failed: progressFailed } = await fetchProgressForBooks(progressTargets);
  const upsertResult = await upsertBooks(books, existingByBookId, progressByBookId);
  const syncTime = String(Math.floor(Date.now() / 1000));

  await prisma.wRMeta.upsert({
    where: { keyName: BOOKS_SYNC_KEY },
    update: { keyValue: syncTime },
    create: { keyName: BOOKS_SYNC_KEY, keyValue: syncTime },
  });

  return {
    bookCount: books.length,
    albumCount,
    hasMp,
    progressTargets: progressTargets.length,
    progressUpdated: progressByBookId.size,
    progressFailed,
    created: upsertResult.created,
    updated: upsertResult.updated,
    syncTime,
  };
}

async function syncReadingSummary() {
  const existingRecords = await prisma.wRReadingSummary.findMany();
  const existingById = new Map(existingRecords.map(record => [record.id, record.readingSeconds]));
  let created = 0;
  let updated = 0;
  let skipped = 0;
  let total = 0;
  let monthCount = 0;
  let registerTime = "";

  const targets = readingSummaryTargets();
  for (const { year, month } of targets) {
    const detail = await callWeReadGateway("/readdata/detail", {
      mode: "monthly",
      baseTime: monthStartUnix(year, month),
    });
    monthCount += 1;

    if (detail.registTime) registerTime = String(detail.registTime);

    const readTimes =
      detail.readTimes && typeof detail.readTimes === "object" ? detail.readTimes : {};
    const entries = Object.entries(readTimes);
    total += entries.length;

    for (const [dayId, seconds] of entries) {
      const readingSeconds = Math.trunc(Number(seconds) || 0);
      const existing = existingById.get(dayId);
      if (existing === undefined) {
        created += 1;
        existingById.set(dayId, readingSeconds);
        await prisma.wRReadingSummary.upsert({
          where: { id: dayId },
          update: { readingSeconds },
          create: { id: dayId, readingSeconds },
        });
      } else if (existing !== readingSeconds) {
        updated += 1;
        existingById.set(dayId, readingSeconds);
        await prisma.wRReadingSummary.upsert({
          where: { id: dayId },
          update: { readingSeconds },
          create: { id: dayId, readingSeconds },
        });
      } else {
        skipped += 1;
      }
    }
  }
  console.log(
    `[sync][readingSummary(gateway-monthly)] targets=${targets
      .map(target => `${target.year}-${String(target.month).padStart(2, "0")}`)
      .join(",")}`,
  );

  const syncTime = String(Math.floor(Date.now() / 1000));
  await prisma.wRMeta.upsert({
    where: { keyName: READING_TIME_SYNC_KEY },
    update: { keyValue: syncTime },
    create: { keyName: READING_TIME_SYNC_KEY, keyValue: syncTime },
  });

  if (registerTime) {
    await prisma.wRMeta.upsert({
      where: { keyName: REGISTER_TIME_KEY },
      update: { keyValue: registerTime },
      create: { keyName: REGISTER_TIME_KEY, keyValue: registerTime },
    });
  }

  const targetYears = Array.from(new Set(targets.map(target => target.year))).sort((a, b) => a - b);

  return {
    years: targetYears.join("-"),
    months: monthCount,
    total,
    created,
    updated,
    skipped,
    syncTime,
    registerTime,
  };
}

function toTrimmedArray(value) {
  return Array.isArray(value) ? value : [];
}

function normalizeReadingProfile(response) {
  const share =
    response.shareInfo && typeof response.shareInfo === "object" ? response.shareInfo : {};
  const preferTime = Array.isArray(response.preferTime)
    ? response.preferTime.map(value => toNumber(value))
    : [];

  return {
    totalReadTime: toNumber(response.totalReadTime),
    readDays: toNumber(response.readDays),
    dayAverageReadTime: toNumber(response.dayAverageReadTime),
    compare: Number.isFinite(Number(response.compare)) ? Number(response.compare) : null,
    preferCategory: toTrimmedArray(response.preferCategory).map(item => ({
      title: item.categoryTitle || item.parentCategoryTitle || "",
      parentTitle: item.parentCategoryTitle || "",
      readingTime: toNumber(item.readingTime),
      readingCount: toNumber(item.readingCount),
    })),
    preferTime,
    preferTimeWord: response.preferTimeWord || "",
    preferAuthor: toTrimmedArray(response.preferAuthor).map(item => ({
      name: item.name || "",
      count: toNumber(item.count),
      readTime: item.readTime || "",
    })),
    preferPublisher: toTrimmedArray(response.preferPublisher).map(item => ({
      name: item.name || "",
      count: toNumber(item.count),
    })),
    readRate: Number.isFinite(Number(response.readRate)) ? Number(response.readRate) : null,
    wrReadTime: toNumber(response.wrReadTime),
    wrListenTime: toNumber(response.wrListenTime),
    readStat: toTrimmedArray(response.readStat).map(item => ({
      stat: item.stat || "",
      counts: item.counts || "",
    })),
    registTime: toNumber(response.registTime),
    medalsCount: toTrimmedArray(response.medals).length,
    readCount: Number.isFinite(Number(share.hadReadingCount))
      ? Number(share.hadReadingCount)
      : null,
    finishedCount: Number.isFinite(Number(share.finishReadingCount))
      ? Number(share.finishReadingCount)
      : null,
    readIds: toTrimmedArray(share.hadReadingBookIds).map(String),
    finishedIds: toTrimmedArray(share.finishReadingBookIds).map(String),
    readLongest: toTrimmedArray(response.readLongest)
      .slice(0, 10)
      .map(item => ({
        bookId: item.book?.bookId || item.albumInfo?.albumId || "",
        title: item.book?.title || item.albumInfo?.name || "",
        author: item.book?.author || "",
        readTime: toNumber(item.readTime),
      })),
  };
}

async function syncReadingProfile() {
  const scopes = readingProfileScopes();

  let count = 0;
  for (const scope of scopes) {
    const response = await callWeReadGatewayWithRetry("/readdata/detail", scope.payload);
    const payload = normalizeReadingProfile(response);
    await prisma.wRReadingProfile.upsert({
      where: { id: scope.id },
      update: { payload },
      create: { id: scope.id, payload },
    });
    count += 1;
  }

  console.log(`[sync][readingProfile(gateway)] success: scopes=${count}`);
  return { scopes: scopes.map(scope => scope.id).join(","), count };
}

async function syncNotebooks() {
  let lastSort;
  let pages = 0;
  let total = 0;
  let totalNoteCount = 0;
  let totalBookCount = 0;

  for (;;) {
    const payload = { count: 100 };
    if (lastSort) payload.lastSort = lastSort;
    const response = await callWeReadGatewayWithRetry("/user/notebooks", payload);
    pages += 1;
    totalBookCount = toNumber(response.totalBookCount, totalBookCount);
    totalNoteCount = toNumber(response.totalNoteCount, totalNoteCount);

    const books = toTrimmedArray(response.books);
    console.log(
      `[sync][notebooks(gateway)] page ${pages} fetched: books=${books.length}, hasMore=${response.hasMore}`,
    );
    for (const entry of books) {
      const bookId = String(entry.bookId || entry.book?.bookId || "");
      if (!bookId) continue;
      const doc = {
        bookId,
        reviewCount: toNumber(entry.reviewCount),
        noteCount: toNumber(entry.noteCount),
        bookmarkCount: toNumber(entry.bookmarkCount),
        sort: toNumber(entry.sort),
      };
      await prisma.wRNotebook.upsert({
        where: { id: bookId },
        update: doc,
        create: { id: bookId, ...doc },
      });
      total += 1;
      if (total % 25 === 0) {
        console.log(`[sync][notebooks(gateway)] upsert completed ${total}`);
      }
    }

    const nextLastSort = books.length ? toNumber(books[books.length - 1].sort) : 0;
    if (
      Number(response.hasMore) !== 1 ||
      !nextLastSort ||
      nextLastSort === lastSort ||
      pages >= 20
    ) {
      break;
    }
    lastSort = nextLastSort;
  }

  console.log(
    `[sync][notebooks(gateway)] success: books=${total}, totalBookCount=${totalBookCount}, totalNoteCount=${totalNoteCount}, pages=${pages}`,
  );
  return { pages, total, totalBookCount, totalNoteCount };
}

function normalizeReadInfo(bookId, response) {
  const detail =
    response.readDetail && typeof response.readDetail === "object" ? response.readDetail : {};
  return {
    id: bookId,
    bookId,
    readingTime: toNumber(response.readingTime ?? detail.totalReadingTime),
    totalReadDay: toNumber(response.totalReadDay ?? detail.totalReadDay),
    continueReadDays: toNumber(detail.continueReadDays),
    beginReadingDate: toNumber(detail.beginReadingDate ?? response.readingBookDate),
    lastReadingDate: toNumber(detail.lastReadingDate),
    finishedDate: toNumberOrNull(response.finishedDate),
    longestReadingTime: toNumber(detail.longestReadingTime),
    longestReadingDate: toNumber(detail.longestReadingDate),
    noteCount: toNumber(response.noteCount),
    reviewCount: toNumber(response.reviewCount ?? detail.contentReviewCount),
    underlineCount: toNumber(response.underlineCount),
    markCount: toNumber(response.markCount),
  };
}

async function syncBookReadInfo() {
  const shelfBooks = await prisma.wRBookShelt.findMany({ select: { bookId: true } });
  const existingReadInfo = await prisma.wRBookReadInfo.findMany({ select: { bookId: true } });
  const existingReadInfoIds = new Set(existingReadInfo.map(row => row.bookId));

  let mode = "full";
  let books = shelfBooks;
  if (!FULL_SYNC) {
    const dirty = pendingReadInfoBookIds;
    mode = dirty === null ? "missing-only" : "changed";
    books = shelfBooks.filter(book => {
      if (!existingReadInfoIds.has(book.bookId)) return true;
      return dirty !== null && dirty.has(book.bookId);
    });
  }

  let completed = 0;
  let updated = 0;
  let failed = 0;

  await mapWithConcurrency(books, READINFO_CONCURRENCY, async book => {
    try {
      const response = await callWeReadGatewayWithRetry("/book/readinfo", { bookId: book.bookId });
      const doc = normalizeReadInfo(book.bookId, response);
      const { id, ...updateData } = doc;
      await prisma.wRBookReadInfo.upsert({
        where: { id },
        update: updateData,
        create: doc,
      });
      updated += 1;
    } catch (error) {
      failed += 1;
      const message = formatError(error).split("\n").filter(Boolean).slice(0, 2).join(" | ");
      console.log(`[sync][bookReadInfo(gateway)] failed for bookId=${book.bookId}: ${message}`);
      if (error && error.upgradeRequired) throw error;
    } finally {
      completed += 1;
      if (books.length > 0 && (completed % 25 === 0 || completed === books.length)) {
        console.log(`[sync][bookReadInfo(gateway)] completed ${completed}/${books.length}`);
      }
      if (READINFO_DELAY_MS > 0) await sleep(READINFO_DELAY_MS);
    }
  });

  console.log(
    `[sync][bookReadInfo(gateway)] success: books=${books.length}, updated=${updated}, failed=${failed}, mode=${mode}`,
  );
  return { books: books.length, updated, failed, mode };
}

function formatError(error) {
  return error instanceof Error ? error.message : String(error);
}

async function main() {
  const steps = [];
  console.log(
    `[sync] Start WeRead gateway sync, skill_version=${WEREAD_SKILL_VERSION}, mode=${FULL_SYNC ? "full" : "incremental"}`,
  );
  console.log(
    "[sync] Backup reminder: keep a fresh raw export under .db-backups/ before data-changing syncs.",
  );
  if (SYNC_SKIP.size > 0) {
    console.log(`[sync] Skipping steps: ${Array.from(SYNC_SKIP).join(",")}`);
  }

  const runStep = async (step, label, run, describe) => {
    if (SYNC_SKIP.has(step)) {
      console.log(`[sync][${label}] skipped`);
      steps.push({ step, ok: true, details: "skipped" });
      return true;
    }
    try {
      const result = await run();
      const details = describe(result);
      console.log(`[sync][${label}] success: ${details}`);
      steps.push({ step, ok: true, details });
      return true;
    } catch (error) {
      const message = formatError(error);
      console.log(`[sync][${label}] failed: ${message}`);
      steps.push({ step, ok: false, error: message });
      if (error && error.upgradeRequired) {
        console.log("[sync] Stopped because the WeRead skill gateway requires an upgrade.");
        process.exitCode = 1;
        return false;
      }
      return true;
    }
  };

  const continued = await runStep(
    "bookshelf",
    "bookshelf(gateway)",
    syncBookshelf,
    result =>
      `books=${result.bookCount}, albums=${result.albumCount}, mp=${result.hasMp ? 1 : 0}, created=${result.created}, updated=${result.updated}, progressTargets=${result.progressTargets}, progressUpdated=${result.progressUpdated}, progressFailed=${result.progressFailed}, syncTime=${result.syncTime}`,
  );
  if (!continued) return;

  await runStep(
    "readingSummary",
    "readingSummary(gateway-monthly)",
    syncReadingSummary,
    result =>
      `years=${result.years}, months=${result.months}, total=${result.total}, created=${result.created}, updated=${result.updated}, skipped=${result.skipped}, syncTime=${result.syncTime}`,
  );

  const afterProfile = await runStep(
    "readingProfile",
    "readingProfile(gateway)",
    syncReadingProfile,
    result => `scopes=${result.count} (${result.scopes})`,
  );
  if (!afterProfile) return;

  await runStep(
    "notebooks",
    "notebooks(gateway)",
    syncNotebooks,
    result =>
      `books=${result.total}, totalBookCount=${result.totalBookCount}, totalNoteCount=${result.totalNoteCount}, pages=${result.pages}`,
  );

  await runStep(
    "bookReadInfo",
    "bookReadInfo(gateway)",
    syncBookReadInfo,
    result =>
      `books=${result.books}, updated=${result.updated}, failed=${result.failed}, mode=${result.mode}`,
  );

  const ok = steps.every(step => step.ok);
  console.log(`[sync] Done. overall=${ok ? "success" : "partial-failure"}`);
  if (!ok) process.exitCode = 1;
}

main()
  .catch(error => {
    console.error(`[sync] fatal: ${formatError(error)}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
