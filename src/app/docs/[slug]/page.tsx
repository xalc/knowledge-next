import { getDocBySlug } from "@/lib/docs";
import { notFound } from "next/navigation";
import { getAllSlugs } from "@/lib/docs";
import { DocBreadcrumb } from "@/components/docs/doc-breadcrumb";
interface PageProps {
  params: Promise<{ slug: string }>;
}
export const revalidate = 3600;

export async function generateStaticParams() {
  const slugs = await getAllSlugs();
  return slugs.map(s => ({
    slug: s,
  }));
}
export default async function DocDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const doc = await getDocBySlug(decodeURIComponent(slug));

  if (!doc) {
    notFound();
  }

  return (
    <div className="space-y-6">
      <DocBreadcrumb slug={slug} />
      <article className="leading-[1.9]">{doc.content}</article>
    </div>
  );
}
