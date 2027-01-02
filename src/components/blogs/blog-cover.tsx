"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { isSupportedCoverUrl } from "@/lib/blogs/cover";
import { PaperCover } from "./paper-cover";

export function BlogCoverFallback({
  title,
  slug,
  className,
}: {
  title: string;
  slug?: string | null;
  className?: string;
}) {
  return <PaperCover title={title} slug={slug} className={className} />;
}

export function BlogCover({
  src,
  className,
  sizes,
  priority = false,
  placeholder,
  fallbackTitle,
  fallbackSlug,
}: {
  src: string;
  className: string;
  sizes: string;
  priority?: boolean;
  placeholder?: string;
  fallbackTitle?: string;
  fallbackSlug?: string | null;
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
          <BlogCoverFallback title={fallbackTitle} slug={fallbackSlug} />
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
