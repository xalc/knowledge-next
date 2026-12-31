import { getDocBySlug } from "@/lib/docs";
import { notFound } from "next/navigation";

export const revalidate = 3600;

export default async function DocPage() {
  const doc = await getDocBySlug("index");
  if (!doc) notFound();
  return <article className="leading-[1.9]">{doc.content}</article>;
}
