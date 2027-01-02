import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Paper-and-ink backdrop for posts without a cover image.
 * The artwork is a faint ink-wash ridge with a small muted sun, quiet enough
 * to sit behind list copy without competing with neighbouring photos.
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
        sizes="(min-width: 640px) 176px, 26vw"
        className="object-cover dark:hidden"
      />
      <Image
        src="/images/paper-cover-dark.webp"
        alt=""
        fill
        sizes="(min-width: 640px) 176px, 26vw"
        className="hidden object-cover dark:block"
      />
    </div>
  );
}
