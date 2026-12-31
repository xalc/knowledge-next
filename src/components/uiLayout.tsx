import Link from "next/link";
import Header from "./header/header";
import { RouteTransition } from "@/components/transition/route-transition";

export default function UILayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        className="sr-only z-50 bg-background focus:not-sr-only focus:fixed focus:p-4"
        href="#main"
      >
        跳至正文
      </a>
      <Header />
      <main className="min-w-0 flex-1 outline-none" id="main" tabIndex={-1}>
        <RouteTransition>{children}</RouteTransition>
      </main>
      <footer className="border-t text-sm text-muted-foreground">
        <div className="site-width flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-7 [&_a:hover]:text-brand">
          <a href="mailto:huntxalc@gmail.com">© HunterX</a>
          <div className="flex gap-5">
            <Link href="/badges">技能认证</Link>
            <Link href="/about">关于我</Link>
          </div>
          <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer">
            陕ICP备2024057216号-1
          </a>
        </div>
      </footer>
    </div>
  );
}
