import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { publicTools } from "@/lib/site-nav";
import { ToolIllustration } from "./tool-illustration";

export default function NavigationPage() {
  return (
    <div className="site-width pb-16 pt-10 md:pt-16">
      <h1 className="page-title">工具箱</h1>
      <nav
        aria-label="常用工具"
        className="mt-6 grid gap-x-8 sm:mt-9 sm:grid-cols-2 lg:grid-cols-3"
      >
        {publicTools.map(item => (
          <Link
            key={item.href}
            href={item.href}
            className="group flex items-center gap-4 border-b py-5 sm:flex-col sm:items-start sm:gap-3 sm:border-none sm:py-3"
          >
            <ToolIllustration name={item.art} />
            <span className="min-w-0">
              <span className="block text-lg font-semibold tracking-tight group-hover:text-brand sm:text-xl">
                {item.title}
              </span>
              <span className="mt-1 block text-sm leading-6 text-muted-foreground sm:mt-2">
                {item.description}
              </span>
            </span>
          </Link>
        ))}
      </nav>
      <div className="mt-6 flex text-sm text-muted-foreground">
        <a
          className="inline-flex items-center gap-1 py-3 hover:text-foreground md:ml-auto"
          href="https://note.huntx.cn"
          target="_blank"
          rel="noopener noreferrer"
        >
          网站历史版本 <ArrowUpRight aria-hidden className="size-4" />
        </a>
      </div>
    </div>
  );
}
