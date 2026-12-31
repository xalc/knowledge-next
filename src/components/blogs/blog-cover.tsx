"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";
import { isSupportedCoverUrl } from "@/lib/blogs/cover";

function firstCharacter(title: string) {
  return Array.from(title.trim())[0] ?? "H";
}

export function BlogCoverFallback({
  title,
  large = false,
  className,
}: {
  title: string;
  large?: boolean;
  className?: string;
}) {
  return (
    <div
      aria-hidden
      className={cn(
        "flex h-full w-full select-none items-center justify-center bg-secondary",
        className,
      )}
    >
      <span
        className={cn(
          "font-serif font-semibold leading-none text-brand/80 dark:text-brand/65",
          large ? "text-5xl sm:text-4xl" : "text-2xl",
        )}
      >
        {firstCharacter(title)}
      </span>
    </div>
  );
}

export function BlogCover({
  src,
  className,
  sizes,
  priority = false,
  placeholder,
  fallbackTitle,
  fallbackLarge = false,
}: {
  src: string;
  className: string;
  sizes: string;
  priority?: boolean;
  placeholder?: string;
  fallbackTitle?: string;
  fallbackLarge?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  // A replacement src (e.g. a newly saved cover) gets a fresh load attempt.
  useEffect(() => {
    setFailed(false);
  }, [src]);
  if (failed && !placeholder && !fallbackTitle) return null;

  return (
    <div
      className={`relative overflow-hidden rounded-lg bg-muted bg-cover bg-center ${className}`}
      style={placeholder ? { backgroundImage: `url(${placeholder})` } : undefined}
    >
      {!placeholder && fallbackTitle && (
        <div className="absolute inset-0">
          <BlogCoverFallback title={fallbackTitle} large={fallbackLarge} />
        </div>
      )}
      {!failed && (
        <Image
          src={src}
          unoptimized={src.startsWith("/") || !isSupportedCoverUrl(src)}
          alt=""
          fill
          sizes={sizes}
          priority={priority}
          onError={() => setFailed(true)}
          className="object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-105"
        />
      )}
    </div>
  );
}
