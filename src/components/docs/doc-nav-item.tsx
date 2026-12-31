import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, FileText, Folder, Notebook } from "lucide-react";
import { DocNode } from "@/types/docs";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";

interface NavProps {
  currentSlug: string;
  onNavigate?: () => void;
}

function containsNote(node: DocNode, slug: string): boolean {
  return node.type === "file"
    ? node.slug === slug
    : node.children?.some(child => containsNote(child, slug));
}

function DocFolder({
  node,
  overview,
  currentSlug,
  onNavigate,
}: NavProps & { node: DocNode; overview?: DocNode }) {
  const hasActiveChild = containsNote(node, currentSlug);
  const [isOpen, setIsOpen] = useState(hasActiveChild);
  useEffect(() => {
    if (hasActiveChild) setIsOpen(true);
  }, [hasActiveChild, currentSlug]);

  const current = overview?.slug === currentSlug;
  const icon = (
    <ChevronRight
      aria-hidden
      className={cn(
        "h-4 w-4 shrink-0 text-muted-foreground motion-safe:transition-transform",
        isOpen && "rotate-90",
      )}
    />
  );
  const label = (
    <>
      <Folder
        aria-hidden
        className={cn(
          "h-4 w-4 shrink-0",
          current || hasActiveChild ? "text-brand" : "text-muted-foreground",
        )}
      />
      <span className="truncate">{node.name}</span>
    </>
  );
  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen}>
      <div
        className={cn(
          "flex items-center rounded-md text-sm font-medium hover:bg-muted",
          current && "bg-muted",
        )}
      >
        {overview ? (
          <>
            <Link
              href={`/docs/${encodeURIComponent(overview.slug)}`}
              aria-current={current ? "page" : undefined}
              title={node.name}
              className="flex h-10 min-w-0 flex-1 items-center gap-2.5 pl-2 hover:underline"
              onClick={onNavigate}
            >
              {label}
            </Link>
            <CollapsibleTrigger
              className="grid h-10 w-10 shrink-0 place-items-center rounded-md hover:bg-foreground/5"
              aria-label={`${isOpen ? "收起" : "展开"}${node.name}`}
            >
              {icon}
            </CollapsibleTrigger>
          </>
        ) : (
          <CollapsibleTrigger
            className="flex h-10 min-w-0 flex-1 items-center gap-2.5 px-2"
            title={node.name}
          >
            {label}
            <span className="ml-auto pr-1">{icon}</span>
          </CollapsibleTrigger>
        )}
      </div>
      <CollapsibleContent className="ml-3 border-l pl-1">
        <DocNavList nodes={node.children ?? []} currentSlug={currentSlug} onNavigate={onNavigate} />
      </CollapsibleContent>
    </Collapsible>
  );
}

export function DocNavList({ nodes, currentSlug, onNavigate }: NavProps & { nodes: DocNode[] }) {
  // A folder can have a sibling Markdown file serving as its overview.
  const folders = new Set(nodes.filter(n => n.type === "directory").map(n => n.slug));
  const entries = nodes
    .filter(n => n.type === "directory" || !folders.has(n.slug))
    .sort((a, b) => {
      if (a.slug === "index") return -1;
      if (b.slug === "index") return 1;
      if (a.type !== b.type) return a.type === "directory" ? -1 : 1;
      return a.name.localeCompare(b.name, "zh-CN", { numeric: true });
    });

  return (
    <div className="space-y-1">
      {entries.map(node => {
        if (node.type === "directory")
          return (
            <DocFolder
              key={node.path}
              node={node}
              currentSlug={currentSlug}
              onNavigate={onNavigate}
              overview={nodes.find(n => n.type === "file" && n.slug === node.slug)}
            />
          );
        const active = node.slug === currentSlug;
        const home = node.slug === "index";
        const Icon = home ? Notebook : FileText;
        return (
          <Link
            key={node.path}
            href={home ? "/docs" : `/docs/${encodeURIComponent(node.slug)}`}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            title={home ? "笔记首页" : node.name}
            className={cn(
              "flex min-h-10 items-center gap-2.5 rounded-md px-2 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground",
              active && "bg-muted font-medium text-foreground",
            )}
          >
            <Icon aria-hidden className={cn("h-4 w-4 shrink-0", active && "text-brand")} />
            <span className="line-clamp-2 [overflow-wrap:anywhere]">
              {home ? "笔记首页" : node.name}
            </span>
          </Link>
        );
      })}
    </div>
  );
}
