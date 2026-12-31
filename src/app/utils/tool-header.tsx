import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

export function ToolHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="mb-8">
      <Link
        href="/utils"
        className="mb-5 inline-flex min-h-10 items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden />
        工具箱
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
