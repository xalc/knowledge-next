import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import styles from "./reading.module.css";
import { ImageLightbox } from "./image-lightbox";
import ReadingContent, {
  getContentHeadings,
  getContentText,
  estimateReadingMinutes,
} from "./reading-content";
import { ToC } from "./toc";

type ArticlePost = {
  id: string;
  title: string;
  slug: string;
  description: string;
  cover?: string | null;
  createdAt: Date | string | number;
  updatedAt: Date | string | number;
  metadata?: { tags?: unknown; author?: unknown } | null;
  postcontent: unknown;
};

type NearbyPost = { title: string; slug: string } | null;

function validDate(value: Date | string | number | null | undefined): Date | null {
  if (value === null || value === undefined) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function dateLabel(value: Date | string | number | null | undefined): string | null {
  const date = validDate(value);
  if (!date) return null;
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(date);
}

function getTags(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((tag): tag is string => typeof tag === "string") : [];
}

function cleanCover(value: unknown): string | null {
  if (typeof value !== "string" || value.startsWith("//")) return null;
  if (/^(https?:\/\/|\/|\.\/|\.\.\/)/i.test(value)) return value;
  return null;
}

export default function BlogEditor({
  post,
  previousPost = null,
  nextPost = null,
}: {
  post: ArticlePost;
  previousPost?: NearbyPost;
  nextPost?: NearbyPost;
}) {
  const headings = getContentHeadings(post.postcontent);
  const readingUnits = getContentText(post.postcontent);
  const createdAt = dateLabel(post.createdAt);
  const updatedAt = dateLabel(post.updatedAt);
  const tags = getTags(post.metadata?.tags);
  const author = typeof post.metadata?.author === "string" ? post.metadata.author : null;
  const cover = cleanCover(post.cover);
  const readingMinutes = estimateReadingMinutes(readingUnits);

  const hasToc = headings.length > 0;

  return (
    <ImageLightbox>
      <main
        className={`site-width ${styles.page}`}
        itemScope
        itemType="https://schema.org/BlogPosting"
      >
        <Link href="/blogs" className={styles.backLink}>
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          返回文章列表
        </Link>

        <div className={styles.grid}>
          <header className={styles.header}>
            <div className={styles.eyebrow}>
              {createdAt && (
                <time dateTime={validDate(post.createdAt)?.toISOString()} itemProp="datePublished">
                  {createdAt}
                </time>
              )}
              <span>约 {readingMinutes} 分钟阅读</span>
              {author && <span itemProp="author">{author}</span>}
            </div>

            <h1 className={styles.title} itemProp="headline">
              {post.title}
            </h1>
            {post.description && (
              <p className={styles.description} itemProp="description">
                {post.description}
              </p>
            )}
            {tags.length > 0 && (
              <div className={styles.tags} aria-label="文章标签">
                {tags.map(tag => (
                  <Link
                    key={tag}
                    href={{ pathname: "/blogs", query: { tag } }}
                    className={styles.tag}
                  >
                    {tag}
                  </Link>
                ))}
              </div>
            )}
          </header>

          {cover && (
            <div className={styles.cover}>
              <button
                type="button"
                className="blog-image-trigger blog-cover-trigger"
                data-blog-image
                data-src={cover}
                data-alt={post.title}
                aria-label={`查看封面大图：${post.title}`}
              >
                <img src={cover} alt={post.title} itemProp="image" fetchPriority="high" />
              </button>
            </div>
          )}

          <article className={styles.article} itemProp="articleBody">
            {hasToc && (
              <details className={styles.mobileToc}>
                <summary>本文目录</summary>
                <ToC items={headings} />
              </details>
            )}
            <ReadingContent postcontent={post.postcontent} />
            <footer className={styles.signoff}>
              <span className={styles.signoffSeal} aria-hidden="true">
                HX
              </span>
              <div className={styles.signoffText}>
                <span className={styles.signoffName}>{author ?? "HunterX"}</span>
                <span className={styles.signoffDates}>
                  {createdAt && (
                    <span>
                      写于{" "}
                      <time dateTime={validDate(post.createdAt)?.toISOString()}>{createdAt}</time>
                    </span>
                  )}
                  {updatedAt && updatedAt !== createdAt && (
                    <span>
                      更新于{" "}
                      <time
                        dateTime={validDate(post.updatedAt)?.toISOString()}
                        itemProp="dateModified"
                      >
                        {updatedAt}
                      </time>
                    </span>
                  )}
                </span>
              </div>
            </footer>
          </article>
          {hasToc && (
            <aside className={styles.sidebar}>
              <ToC items={headings} />
            </aside>
          )}

          {(previousPost || nextPost) && (
            <nav className={styles.navigation} aria-label="相邻文章">
              {previousPost ? (
                <Link
                  href={`/blogs/${previousPost.slug}`}
                  className={`${styles.navigationLink} ${styles.navigationPrev}`}
                >
                  <span className={styles.navigationLabel}>
                    <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
                    上一篇
                  </span>
                  <span className={styles.navigationTitle}>{previousPost.title}</span>
                </Link>
              ) : (
                <span />
              )}
              {nextPost && (
                <Link
                  href={`/blogs/${nextPost.slug}`}
                  className={`${styles.navigationLink} ${styles.navigationNext}`}
                >
                  <span className={styles.navigationLabel}>
                    下一篇
                    <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                  </span>
                  <span className={styles.navigationTitle}>{nextPost.title}</span>
                </Link>
              )}
            </nav>
          )}
        </div>
      </main>
    </ImageLightbox>
  );
}
