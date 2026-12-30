import Link from "next/link";
import { cn } from "@/lib/utils";
import { Blog } from "@/types/blogs";
import { BlogCover } from "./blog-cover";
import { getIllustration } from "./illustrations";

const dateFormat = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export default function BlogItem({ blog, className }: { blog: Blog; className?: string }) {
  const { title, description, slug } = blog;
  const cover = getIllustration(slug) ?? blog.cover;
  const createdAt = new Date(blog.createdAt);
  const date = Number.isNaN(createdAt.getTime()) ? null : createdAt.toISOString();
  return (
    <Link
      href={`/blogs/${slug}`}
      className={cn("group flex items-center gap-4 py-6 sm:gap-8 md:py-8", className)}
    >
      <div className="min-w-0 flex-1 md:grid md:grid-cols-[7.5rem_minmax(0,1fr)] md:gap-8">
        <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted-foreground md:mb-0 md:block md:space-y-2 md:pt-1.5 md:text-sm">
          <time dateTime={date ?? undefined} className="tabular-nums">
            {date ? dateFormat.format(createdAt).replaceAll("/", ".") : "—"}
          </time>
          {blog.metadata?.tags?.length > 0 && (
            <div className="flex flex-wrap gap-x-2 gap-y-1 break-words text-xs leading-5">
              {blog.metadata.tags.slice(0, 3).map(tag => (
                <span key={tag}>#{tag}</span>
              ))}
            </div>
          )}
        </div>
        <div className="min-w-0 max-w-[40rem] [overflow-wrap:anywhere]">
          <h2 className="text-lg font-semibold leading-snug tracking-tight transition-colors group-hover:text-brand sm:text-[22px]">
            {title}
          </h2>
          {description && (
            <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted-foreground sm:text-[15px] sm:leading-7">
              {description}
            </p>
          )}
        </div>
      </div>
      {cover && (
        <BlogCover
          src={cover}
          className="aspect-square w-[24%] shrink-0 sm:aspect-[16/9] sm:w-44 lg:w-52"
          sizes="(min-width: 1024px) 208px, (min-width: 640px) 176px, 24vw"
        />
      )}
    </Link>
  );
}
