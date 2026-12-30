"use client";

import { useState } from "react";
import Image from "next/image";

export function BlogCover({
  src,
  className,
  sizes,
  priority = false,
  placeholder,
}: {
  src: string;
  className: string;
  sizes: string;
  priority?: boolean;
  placeholder?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed && !placeholder) return null;

  return (
    <div
      className={`relative overflow-hidden rounded-lg bg-muted bg-cover bg-center ${className}`}
      style={placeholder ? { backgroundImage: `url(${placeholder})` } : undefined}
    >
      {!failed && (
        <Image
          src={src}
          unoptimized={src.startsWith("/images/")}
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
