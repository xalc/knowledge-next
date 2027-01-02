import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Ink-wash backdrop for posts without a cover image.
 * Light mode uses the detailed layered landscape with pines; dark mode uses a
 * simplified two-ridge dusk scene, since fine detail turns to noise on a dark page.
 * Both stay muted so they never compete with real cover photos.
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
