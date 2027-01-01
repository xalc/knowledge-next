import PostsDashboardPage from "@/components/dashboard/posts";
import { verifySession } from "@/lib/dal";
import { redirect } from "next/navigation";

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
  return <PostsDashboardPage initialDraftId={typeof draft === "string" ? draft : null} />;
}
