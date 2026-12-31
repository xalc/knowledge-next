"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import { Search } from "lucide-react";
import { DocNode } from "@/types/docs";
import { Input } from "@/components/ui/input";
import { DocNavList } from "./doc-nav-item";

function findNotes(nodes: DocNode[], keyword: string): DocNode[] {
  return nodes.flatMap(node =>
    node.type === "directory"
      ? findNotes(node.children ?? [], keyword)
      : node.name.toLowerCase().includes(keyword)
        ? [node]
        : [],
  );
}

export function DocNav({ tree, onNavigate }: { tree: DocNode[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  const currentSlug =
    pathname === "/docs" ? "index" : decodeURIComponent(pathname.split("/").pop());
  const [query, setQuery] = useState("");
  const keyword = query.trim().toLowerCase();
  const nodes = keyword ? findNotes(tree, keyword) : tree;

  return (
    <>
      <div className="relative mb-5">
        <Search aria-hidden className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
        <Input
          aria-label="搜索笔记标题"
          placeholder="搜索笔记"
          type="search"
          value={query}
          onChange={event => setQuery(event.target.value)}
          className="h-10 rounded-lg bg-card/50 pl-9 shadow-none"
        />
      </div>
      <nav aria-label="笔记目录" className="min-h-0 overflow-y-auto overscroll-contain pb-4">
        {nodes.length > 0 ? (
          <DocNavList nodes={nodes} currentSlug={currentSlug} onNavigate={onNavigate} />
        ) : (
          <p role="status" className="py-3 text-sm text-muted-foreground">
            没有匹配的笔记
          </p>
        )}
      </nav>
    </>
  );
}
