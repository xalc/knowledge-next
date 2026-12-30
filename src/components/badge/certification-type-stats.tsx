export default function CertificationTypeStats({ categories }: { categories: [string, number][] }) {
  const total = categories.reduce((sum, [, count]) => sum + count, 0);
  return (
    <dl className="my-10 grid gap-x-10 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
      {categories.map(([name, count]) => (
        <div key={name} className="flex flex-wrap justify-between gap-y-3 text-sm">
          <dt>{name}</dt>
          <dd>
            {count}{" "}
            <span className="ml-1 text-muted-foreground">
              ({Math.round((count / total) * 100)}%)
            </span>
          </dd>
          <div aria-hidden className="h-1 w-full overflow-hidden rounded-full bg-border">
            <div className="h-full bg-brand" style={{ width: (count / total) * 100 + "%" }} />
          </div>
        </div>
      ))}
    </dl>
  );
}
