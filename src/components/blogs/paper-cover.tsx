import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Ink-wash backdrop for posts without a cover image.
 * The artwork is a layered mountain landscape with a small vermilion sun,
 * muted enough to read as a painting without competing with real photos.
 */
export function PaperCover({
  className,
}: {
  title?: string;
  slug?: string | null;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      data-cover-fallback=""
      className={cn("relative h-full w-full select-none overflow-hidden bg-muted", className)}
    >
      <Image
        src="/images/paper-cover-light.webp"
        alt=""
        fill
        sizes="(min-width: 1024px) 320px, (min-width: 640px) 240px, 60vw"
        className="object-cover dark:hidden"
      />
      <Image
        src="/images/paper-cover-dark.webp"
        alt=""
        fill
        sizes="(min-width: 1024px) 320px, (min-width: 640px) 240px, 60vw"
        className="hidden object-cover dark:block"
      />
    </div>
  );
}
