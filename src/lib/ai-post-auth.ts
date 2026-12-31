import { timingSafeEqual } from "node:crypto";

export function isAiPostConfigured(): boolean {
  return Boolean(process.env.AI_POST_TOKEN && process.env.AI_POST_USER_EMAIL);
}

export function hasValidAiPostToken(request: Request): boolean {
  const expected = process.env.AI_POST_TOKEN;
  if (!expected) return false;

  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match) return false;

  const actual = Buffer.from(match[1]);
  const target = Buffer.from(expected);
  return actual.length === target.length && timingSafeEqual(actual, target);
}

type RateScope = "read" | "write" | "upload";
type RateBucket = { startedAt: number; count: number };

const RATE_WINDOW_MS = 60_000;
const RATE_LIMITS: Record<RateScope, number> = {
  read: 120,
  write: 30,
  upload: 30,
};
const rateBuckets = new Map<string, RateBucket>();

function clientKey(request: Request): string {
  const direct = request.headers.get("x-real-ip")?.trim();
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return (direct || forwarded || "unknown").slice(0, 120);
}

/** In-process request limit for the AI Post API. Returns seconds until retry is allowed. */
export function aiPostRateLimitRetryAfter(request: Request, scope: RateScope): number | null {
  const now = Date.now();
  const key = `${scope}:${clientKey(request)}`;
  const current = rateBuckets.get(key);

  if (!current || now - current.startedAt >= RATE_WINDOW_MS) {
    if (rateBuckets.size >= 10_000) {
      for (const [bucketKey, bucket] of rateBuckets) {
        if (now - bucket.startedAt >= RATE_WINDOW_MS) rateBuckets.delete(bucketKey);
        if (rateBuckets.size < 9_000) break;
      }
      if (rateBuckets.size >= 10_000) {
        const oldest = rateBuckets.keys().next().value;
        if (oldest) rateBuckets.delete(oldest);
      }
    }
    rateBuckets.set(key, { startedAt: now, count: 1 });
    return null;
  }

  current.count += 1;
  if (current.count <= RATE_LIMITS[scope]) return null;
  return Math.max(1, Math.ceil((RATE_WINDOW_MS - (now - current.startedAt)) / 1000));
}

export function resetAiPostRateLimitState(): void {
  rateBuckets.clear();
}
