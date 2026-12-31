import Link from "next/link";
import Image from "next/image";
import { Github, Mail } from "lucide-react";
import { Suspense } from "react";
import TopBadge from "@/components/badge/top-badge";

export const metadata = { title: "关于我" };

export default function AboutPage() {
  return (
    <div className="site-width space-y-16 py-12 sm:py-20">
      <section className="grid items-center gap-8 md:grid-cols-[1.25fr_1fr] lg:gap-20">
        <div>
          <h1 className="page-title">关于 HunterX</h1>
          <div className="mt-6 space-y-4 leading-loose text-foreground/80 [&_a]:text-brand [&_a]:underline [&_a]:underline-offset-4">
            <p>
              我是一名全栈开发者，平时用 React 和 Next.js 做网站，也在尝试把 AI 用到写作和开发里。
            </p>
            <p>
              每次遇到值得记住的问题，我会把过程整理成<Link href="/docs">笔记</Link>
              。想得更清楚了，就写成一篇<Link href="/blogs">博客</Link>
              。这里也收录了我的生活周记和最近读过的<Link href="/reading">书</Link>。
            </p>
          </div>
          <div className="mt-7 flex gap-6 text-sm font-medium">
            <a
              href="mailto:huntxalc@gmail.com"
              className="flex items-center gap-2 hover:text-brand"
            >
              <Mail size={17} />
              给我发邮件
            </a>
            <a
              href="https://github.com/xalc"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 hover:text-brand"
            >
              <Github size={17} />
              GitHub
            </a>
          </div>
        </div>
        <Image
          src="/images/study.webp"
          alt="窗边书桌、电脑和几摞书的插画"
          className="w-full rounded-xl"
          width={480}
          height={318}
          unoptimized
          priority
        />
      </section>
      <Suspense>
        <TopBadge />
      </Suspense>
    </div>
  );
}
