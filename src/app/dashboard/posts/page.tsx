import PostsDashboardPage from "@/components/dashboard/posts";
import { verifySession } from "@/lib/dal";
import { redirect } from "next/navigation";
import { listManagedPosts } from "../actions";

export const metadata = { title: "文章管理", robots: { index: false, follow: false } };

export default async function ManagedPostsPage({
  searchParams,
}: {
  searchParams: Promise<{ draft?: string | string[] }>;
}) {
  const user = await verifySession();

  if (!user || !user.isAuth) {
    redirect("/auth/signin");
  }

  const { draft } = await searchParams;
  const draftId = typeof draft === "string" && draft ? draft : null;
  return (
    <PostsDashboardPage
      initialDraftId={draftId}
      initialIndex={draftId ? undefined : await listManagedPosts()}
    />
  );
}
