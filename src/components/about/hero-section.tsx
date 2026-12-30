import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Github, Mail } from "lucide-react";
import styles from "./hero.module.css";

export function HeroSection() {
  return (
    <section className={styles.hero}>
      <div className="site-width relative z-10">
        <h1 className={styles.title}>
          你好，我是 <span>HunterX</span>
          <i>.</i>
        </h1>
        <p className="mt-5 text-base leading-[1.9] text-foreground/75 sm:text-lg sm:leading-[1.9]">
          一名热爱阅读与写作的全栈开发者。
          <br />
          在这里，记录技术探索、读书笔记和生活日常。
        </p>
        <div className="mt-7 flex items-center gap-2 sm:mt-8">
          <Link
            href="/blogs"
            className="group mr-3 flex h-11 items-center gap-4 rounded-lg bg-primary px-5 text-[15px] font-medium text-primary-foreground transition-colors hover:bg-primary/85"
          >
            阅读博客{" "}
            <ArrowRight
              size={17}
              className="motion-safe:transition-transform motion-safe:group-hover:translate-x-1"
            />
          </Link>
          <a
            href="https://github.com/xalc"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="GitHub"
            className={styles.social}
          >
            <Github size={20} />
          </a>
          <a href="mailto:huntxalc@gmail.com" aria-label="给我发邮件" className={styles.social}>
            <Mail size={20} />
          </a>
        </div>
      </div>
      <Image
        alt=""
        className={styles.view}
        src="/images/summit.webp"
        width={2060}
        height={763}
        priority
        unoptimized
      />
    </section>
  );
}
