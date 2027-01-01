import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

export function ToolHeader({
  title,
  children,
  backHref = "/utils",
  backLabel = "工具箱",
}: {
  title: string;
  children?: ReactNode;
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <header className="mb-8">
      <Link
        href={backHref}
        className="mb-5 inline-flex min-h-10 items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {backLabel}
      </Link>
      <h1 className="page-title">{title}</h1>
      {children && (
        <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
          {children}
        </p>
      )}
    </header>
  );
}
