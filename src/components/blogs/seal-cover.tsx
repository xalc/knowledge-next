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

function SealMotif({ variant }: { variant: number }) {
  if (variant === 1) {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 400 300"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none absolute inset-0 h-full w-full text-foreground"
      >
        <circle cx="70" cy="180" r="112" fill="hsl(var(--brand))" fillOpacity="0.88" />
        <path
          d="M0 300 L0 250 C44 238 82 260 126 232 C160 210 186 226 214 204 L214 300 Z"
          fill="currentColor"
          fillOpacity="0.13"
        />
        <path
          d="M112 300 C168 270 214 280 268 248 C316 219 356 238 400 224 L400 300 Z"
          fill="currentColor"
          fillOpacity="0.07"
        />
      </svg>
    );
  }
  if (variant === 2) {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 400 300"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none absolute inset-0 h-full w-full text-foreground"
      >
        <circle cx="86" cy="62" r="26" fill="hsl(var(--brand))" fillOpacity="0.9" />
        <path
          d="M0 300 L0 214 C50 190 84 210 124 168 C158 131 194 158 232 118 C264 84 302 122 338 150 C360 166 382 172 400 168 L400 300 Z"
          fill="currentColor"
          fillOpacity="0.1"
        />
        <path
          d="M0 300 C58 268 108 284 162 258 C220 230 262 256 318 236 C350 224 378 228 400 220 L400 300 Z"
          fill="currentColor"
          fillOpacity="0.14"
        />
      </svg>
    );
  }
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 400 300"
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 h-full w-full text-foreground"
    >
      <circle cx="334" cy="76" r="42" fill="hsl(var(--brand))" fillOpacity="0.9" />
      <path
        d="M0 300 L0 240 C46 224 76 242 118 208 C150 183 172 198 208 166 C238 140 264 170 294 155 C330 137 358 158 400 146 L400 300 Z"
        fill="currentColor"
        fillOpacity="0.09"
      />
      <path
        d="M0 300 L0 268 C60 250 108 278 168 246 C220 218 264 254 318 230 C350 216 376 228 400 220 L400 300 Z"
        fill="currentColor"
        fillOpacity="0.13"
      />
    </svg>
  );
}

const SEAL_POSITIONS: CSSProperties[] = [
  { left: "14%", top: "50%", transform: "translateY(-50%)" },
  { right: "14%", top: "50%", transform: "translateY(-50%)" },
  { right: "10%", bottom: "10%" },
];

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
  const variant = hashString(slug || title) % 3;
  const twoCharacters = characters.length > 1;

  return (
    <div
      aria-hidden="true"
      className={cn(
        "relative flex h-full w-full select-none items-center justify-center overflow-hidden",
        className,
      )}
      style={
        {
          containerType: "size",
          backgroundImage:
            "radial-gradient(120% 115% at 50% 0%, hsl(var(--card)) 0%, hsl(var(--secondary)) 58%, hsl(var(--muted)) 100%)",
        } as CSSProperties
      }
    >
      <SealMotif variant={variant} />
      <span className="absolute grid place-items-center" style={SEAL_POSITIONS[variant]}>
        <span
          className="grid aspect-square place-items-center"
          style={{
            width: "36cqmin",
            borderRadius: "7%",
            backgroundColor: SEAL_INK,
            boxShadow: "inset 0 0 0 0.7cqmin rgba(251, 246, 234, 0.86)",
            color: SEAL_PAPER,
            fontFamily: "var(--font-serif), serif",
            fontWeight: 700,
            lineHeight: 1,
          }}
        >
          <span
            className="flex flex-col items-center"
            style={{
              fontSize: twoCharacters ? "13cqmin" : "18cqmin",
              gap: twoCharacters ? "1.6cqmin" : 0,
            }}
          >
            {characters.split("").map((character, index) => (
              <span key={`${character}-${index}`}>{character}</span>
            ))}
          </span>
        </span>
      </span>
    </div>
  );
}
