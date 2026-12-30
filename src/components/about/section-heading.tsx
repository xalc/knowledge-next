import { ArrowRight, type LucideIcon } from "lucide-react";
import Link from "next/link";

export function SectionHeading({
  icon: Icon,
  title,
  href,
  label,
}: {
  icon: LucideIcon;
  title: string;
  href: string;
  label: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2 border-b pb-4">
      <h2 className="flex items-center gap-2.5 text-[21px] font-semibold tracking-tight sm:text-2xl">
        <Icon aria-hidden className="size-[22px] text-brand" strokeWidth={1.8} />
        {title}
      </h2>
      <Link
        href={href}
        className="group flex items-center gap-1.5 py-1 text-sm text-muted-foreground transition-colors hover:text-brand"
      >
        {label}
        <ArrowRight
          size={15}
          className="motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5"
        />
      </Link>
    </div>
  );
}
