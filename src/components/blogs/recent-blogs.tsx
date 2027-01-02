import { getRecentPosts } from "@/lib/blogs/blogs";
import { BlogCover, BlogCoverFallback } from "./blog-cover";
import { getPostCover } from "./illustrations";
import Link from "next/link";
import { NotebookPen } from "lucide-react";
import { SectionHeading } from "../about/section-heading";

const date = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export default async function RecentPosts() {
  const posts = (await getRecentPosts()).slice(0, 4);
  return (
    <section>
      <SectionHeading icon={NotebookPen} title="最新文章" label="全部文章" href="/blogs" />
      <ul className="divide-y">
        {posts.map(post => {
          const cover = getPostCover(post.slug, post.cover);
          return (
            <li key={post.slug}>
              <Link
                href={"/blogs/" + post.slug}
                className="group flex items-center gap-4 rounded-lg py-5 sm:gap-6 sm:py-6"
              >
                <div className="relative aspect-square w-[26%] shrink-0 overflow-hidden rounded-lg bg-muted sm:aspect-[3/2]">
                  {cover ? (
                    <BlogCover
                      key={cover}
                      src={cover}
                      className="h-full w-full"
                      sizes="(max-width: 640px) 26vw, 180px"
                      fallbackTitle={post.title}
                      fallbackSlug={post.slug}
                    />
                  ) : (
                    <BlogCoverFallback title={post.title} slug={post.slug} />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="mb-2 flex items-center gap-2.5 text-[13px] text-muted-foreground">
                    <time
                      dateTime={new Date(post.createdAt).toISOString()}
                      className="tabular-nums"
                    >
                      {date.format(new Date(post.createdAt)).replaceAll("/", ".")}
                    </time>
                    {post.metadata?.tags?.length > 0 && (
                      <>
                        <span className="size-[3px] rounded-full bg-muted-foreground/60" />
                        <span className="truncate">{post.metadata.tags.join(" / ")}</span>
                      </>
                    )}
                  </div>
                  <h3 className="line-clamp-2 text-balance text-lg font-semibold leading-snug tracking-tight transition-colors group-hover:text-brand group-active:text-brand sm:text-[21px]">
                    {post.title}
                  </h3>
                  {post.description && (
                    <p className="mt-2 hidden truncate text-[15px] text-muted-foreground sm:block">
                      {post.description}
                    </p>
                  )}
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
      {!posts.length && (
        <p className="py-6 text-sm text-muted-foreground">
          暂时没有文章，可以先去
          <Link href="/docs" className="text-brand">
            看看笔记
          </Link>
          。
        </p>
      )}
    </section>
  );
}
