import { getDocTreeCached } from "@/lib/docs";
import { DocNav } from "@/components/docs/doc-nav";
import { MobileNav } from "@/components/docs/mobile-nav";

export const metadata = { title: "笔记" };

export default async function DocLayout({ children }: { children: React.ReactNode }) {
  const tree = await getDocTreeCached();

  return (
    <div className="site-width pb-20 pt-5 md:pt-12">
      <div className="mb-7 flex items-center justify-between border-b pb-4 md:hidden">
        <span className="text-xl font-semibold">笔记</span>
        <MobileNav tree={tree} />
      </div>
      <div className="flex">
        <aside className="sticky top-24 hidden max-h-[calc(100dvh-7rem)] w-56 shrink-0 flex-col pr-5 md:flex lg:w-64 lg:pr-7">
          <h2 className="mb-5 text-xl font-semibold">笔记</h2>
          <DocNav tree={tree} />
        </aside>
        <div aria-hidden className="hidden w-px shrink-0 self-stretch bg-border md:block" />
        <div className="min-w-0 flex-1 md:pl-9 lg:pl-16">
          <div className="max-w-[46rem] [overflow-wrap:anywhere]">{children}</div>
        </div>
      </div>
    </div>
  );
}
