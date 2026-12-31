import Link from "next/link";
import { cn } from "@/lib/utils";
import { Blog } from "@/types/blogs";
import { BlogCover, BlogCoverFallback } from "./blog-cover";
import { getPostCover } from "./illustrations";

const dateFormat = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

interface BlogItemProps {
  blog: Blog;
  filters: { q?: string; tag?: string };
  lead: boolean;
}

export default function BlogItem({ blog, filters, lead }: BlogItemProps) {
  const { title, description, slug } = blog;
  const cover = getPostCover(slug, blog.cover);
  const createdAt = new Date(blog.createdAt);
  const date = Number.isNaN(createdAt.getTime()) ? null : createdAt.toISOString();
  return (
    <Link
      id={`post-${slug}`}
      href={{ pathname: `/blogs/${slug}`, query: filters }}
      className={cn(
        "group flex items-center gap-4 rounded-lg py-6 sm:gap-7",
        lead &&
          "flex-col items-stretch gap-5 pb-8 pt-0 sm:flex-row sm:items-center sm:gap-8 sm:pb-10",
      )}
    >
      <div
        className={cn(
          "relative shrink-0 overflow-hidden rounded-lg bg-muted",
          lead
            ? "aspect-[2/1] w-full sm:aspect-[3/2] sm:w-[48%]"
            : "aspect-square w-[26%] sm:aspect-[3/2] sm:w-44",
        )}
      >
        {cover ? (
          <BlogCover
            key={cover}
            src={cover}
            priority={lead}
            className="h-full w-full"
            sizes={lead ? "(min-width: 640px) 400px, 90vw" : "(min-width: 640px) 176px, 26vw"}
            fallbackTitle={title}
            fallbackLarge={lead}
          />
        ) : (
          <BlogCoverFallback title={title} large={lead} />
        )}
      </div>
      <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted-foreground">
          <time dateTime={date ?? undefined} className="tabular-nums">
            {date ? dateFormat.format(createdAt).replaceAll("/", ".") : "—"}
          </time>
          {blog.metadata?.tags?.slice(0, 3).map(tag => <span key={tag}>#{tag}</span>)}
        </div>
        <h2
          className={cn(
            "text-balance font-semibold leading-snug tracking-tight transition-colors group-hover:text-brand group-active:text-brand",
            lead ? "text-2xl sm:text-[32px]" : "text-lg max-[360px]:text-base sm:text-[21px]",
          )}
        >
          {title}
        </h2>
        {description && (
          <p
            className={cn(
              "mt-2 line-clamp-2 text-sm leading-relaxed text-muted-foreground sm:text-[15px] sm:leading-7",
              lead && "text-base sm:mt-4 sm:line-clamp-3 sm:text-base",
            )}
          >
            {description}
          </p>
        )}
      </div>
    </Link>
  );
}
