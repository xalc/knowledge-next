import type { ReadingProfile } from "@/lib/wereader/wr-db";

export default function AuthorPicks({
  authors,
  publishers,
}: {
  authors: ReadingProfile["preferAuthor"];
  publishers: ReadingProfile["preferPublisher"];
}) {
  const topAuthors = authors.slice(0, 5);
  const topPublishers = publishers.slice(0, 5);

  return (
    <section aria-label="常读的作者与出版社">
      <div className="grid gap-12 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-16">
        <div>
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">常读的作者</h2>
            <span className="text-xs text-muted-foreground sm:text-sm">十年累计</span>
          </div>
          {topAuthors.length === 0 ? (
            <p className="mt-6 text-sm text-muted-foreground">暂无作者数据。</p>
          ) : (
            <ol className="mt-6 space-y-4">
              {topAuthors.map(author => (
                <li key={author.name} className="flex items-baseline gap-4">
                  <span className="min-w-0 flex-1 truncate text-base font-medium sm:text-lg">
                    {author.name}
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground sm:text-sm">
                    {author.count} 本，{author.readTime}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>

        <div>
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">常看的出版社</h2>
            <span className="text-xs text-muted-foreground sm:text-sm">十年累计</span>
          </div>
          {topPublishers.length === 0 ? (
            <p className="mt-6 text-sm text-muted-foreground">暂无出版社数据。</p>
          ) : (
            <ul className="mt-6 space-y-3.5">
              {topPublishers.map(publisher => (
                <li
                  key={publisher.name}
                  className="flex items-baseline justify-between gap-4 text-sm"
                >
                  <span className="min-w-0 truncate text-foreground/90">{publisher.name}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    {publisher.count} 本
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
