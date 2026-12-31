import { getDocTreeCached } from "@/lib/docs";
import { DocNav } from "@/components/docs/doc-nav";
import { MobileNav } from "@/components/docs/mobile-nav";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";

export const metadata = { title: "笔记" };

export default async function DocLayout({ children }: { children: React.ReactNode }) {
  const tree = await getDocTreeCached();

  return (
    <div className="site-width pb-20 pt-5 md:pt-12">
      <div className="mb-7 flex items-center justify-between border-b pb-4 md:hidden">
        <span className="text-xl font-semibold">笔记</span>
        <MobileNav tree={tree} />
      </div>
      <ResizablePanelGroup direction="horizontal" className="!h-auto !overflow-visible">
        <ResizablePanel
          defaultSize={24}
          minSize={20}
          maxSize={40}
          className="hidden min-w-0 !overflow-visible md:block"
        >
          <aside className="sticky top-24 flex max-h-[calc(100dvh-7rem)] flex-col pr-5 lg:pr-7">
            <h2 className="mb-5 text-xl font-semibold">笔记</h2>
            <DocNav tree={tree} />
          </aside>
        </ResizablePanel>
        <ResizableHandle withHandle className="hidden hover:bg-foreground/30 md:flex" />
        <ResizablePanel defaultSize={76} className="min-w-0 !overflow-visible">
          <div className="md:pl-9 lg:pl-16">
            <div className="max-w-[46rem] [overflow-wrap:anywhere]">{children}</div>
          </div>
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  );
}
