import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

function hashString(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

// Three quiet ridge silhouettes: only a whisper of landscape so the title stays the focal point.
const RIDGES = [
  "M0 300 L0 262 C58 252 96 266 148 246 C196 228 224 240 262 226 C312 206 352 218 400 210 L400 300 Z",
  "M0 300 L0 270 C52 258 100 274 154 254 C210 234 248 254 304 238 C344 226 372 230 400 224 L400 300 Z",
  "M0 300 L0 248 C50 240 90 254 142 234 C186 218 220 228 262 212 C310 192 350 206 400 198 L400 300 Z",
];

/** A sheet of paper with a faint ink-wash ridge, used when a post has no cover image. */
export function PaperCover({
  title,
  slug,
  className,
}: {
  title: string;
  slug?: string | null;
  className?: string;
}) {
  const variant = hashString(slug || title) % RIDGES.length;

  return (
    <div
      aria-hidden="true"
      data-cover-fallback=""
      className={cn("relative h-full w-full select-none overflow-hidden", className)}
      style={
        {
          backgroundImage: "linear-gradient(165deg, hsl(var(--card)) 0%, hsl(var(--muted)) 100%)",
        } as CSSProperties
      }
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 400 300"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none absolute inset-0 h-full w-full text-foreground opacity-[0.055] dark:opacity-[0.085]"
      >
        <path d={RIDGES[variant]} fill="currentColor" />
      </svg>
    </div>
  );
}
