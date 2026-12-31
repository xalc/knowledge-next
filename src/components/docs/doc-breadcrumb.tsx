import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { DocNode } from "@/types/docs";
import { getDocTreeCached } from "@/lib/docs";
import { Fragment } from "react";
import Link from "next/link";

function getTrail(nodes: DocNode[], slug: string): DocNode[] {
  for (const node of nodes) {
    if (node.type === "file" && node.slug === slug) return [node];
    if (node.children) {
      const trail = getTrail(node.children, slug);
      if (trail.length) {
        const overview = nodes.find(n => n.type === "file" && n.slug === node.slug);
        return [overview ?? node, ...trail];
      }
    }
  }
  return [];
}

export async function DocBreadcrumb({ slug }: { slug: string }) {
  const tree = await getDocTreeCached();
  const trail = getTrail(tree, decodeURIComponent(slug));
  if (!trail.length) return null;
  return (
    <Breadcrumb aria-label="当前位置">
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink asChild>
            <Link href="/docs">笔记</Link>
          </BreadcrumbLink>
        </BreadcrumbItem>
        {trail.map((node, index) => (
          <Fragment key={node.path}>
            <BreadcrumbSeparator />
            <BreadcrumbItem className="max-w-full">
              {index === trail.length - 1 ? (
                <BreadcrumbPage>{node.name}</BreadcrumbPage>
              ) : node.type === "file" ? (
                <BreadcrumbLink asChild>
                  <Link href={`/docs/${encodeURIComponent(node.slug)}`}>{node.name}</Link>
                </BreadcrumbLink>
              ) : (
                <span>{node.name}</span>
              )}
            </BreadcrumbItem>
          </Fragment>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
