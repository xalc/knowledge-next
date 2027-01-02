import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

const SEAL_INK = "hsl(13 78% 42%)";
const SEAL_PAPER = "#fbf6ea";

function hashString(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * A title becomes a two-character seal when it opens with Chinese text,
 * otherwise it keeps its leading letter or digit.
 */
export function sealCharacters(title: string): string {
  const trimmed = title.trim();
  if (!trimmed) return "H";
  if (/^[\u3400-\u9fff]/.test(trimmed)) {
    const characters = trimmed.match(/[\u3400-\u9fff]/g) ?? [];
    return characters.slice(0, 2).join("") || trimmed.slice(0, 1);
  }
  const latin = trimmed.match(/[A-Za-z0-9]/);
  return latin ? latin[0].toUpperCase() : trimmed.slice(0, 1);
}

// Three quiet ridge silhouettes: only a whisper of landscape so the title stays the focal point.
const RIDGES = [
  "M0 300 L0 262 C58 252 96 266 148 246 C196 228 224 240 262 226 C312 206 352 218 400 210 L400 300 Z",
  "M0 300 L0 270 C52 258 100 274 154 254 C210 234 248 254 304 238 C344 226 372 230 400 224 L400 300 Z",
  "M0 300 L0 248 C50 240 90 254 142 234 C186 218 220 228 262 212 C310 192 350 206 400 198 L400 300 Z",
];

function SealMotif({ variant }: { variant: number }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 400 300"
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 h-full w-full text-foreground opacity-[0.06] dark:opacity-[0.09]"
    >
      <path d={RIDGES[variant]} fill="currentColor" />
    </svg>
  );
}

export function SealCover({
  title,
  slug,
  className,
}: {
  title: string;
  slug?: string | null;
  className?: string;
}) {
  const characters = sealCharacters(title);
  const variant = hashString(slug || title) % RIDGES.length;
  const twoCharacters = characters.length > 1;

  return (
    <div
      aria-hidden="true"
      className={cn("relative h-full w-full select-none overflow-hidden", className)}
      style={
        {
          containerType: "size",
          backgroundImage: "linear-gradient(165deg, hsl(var(--card)) 0%, hsl(var(--muted)) 100%)",
        } as CSSProperties
      }
    >
      <SealMotif variant={variant} />
      <span
        className="absolute grid aspect-square place-items-center"
        style={{
          right: "9%",
          bottom: "9%",
          width: "28cqmin",
          borderRadius: "8%",
          backgroundColor: SEAL_INK,
          boxShadow: "inset 0 0 0 0.5cqmin rgba(251, 246, 234, 0.82)",
          color: SEAL_PAPER,
          fontFamily: "var(--font-serif), serif",
          fontWeight: 700,
          lineHeight: 1,
        }}
      >
        <span
          className="flex flex-col items-center"
          style={{
            fontSize: twoCharacters ? "9.4cqmin" : "14cqmin",
            gap: twoCharacters ? "1.2cqmin" : 0,
          }}
        >
          {characters.split("").map((character, index) => (
            <span key={`${character}-${index}`}>{character}</span>
          ))}
        </span>
      </span>
    </div>
  );
}
