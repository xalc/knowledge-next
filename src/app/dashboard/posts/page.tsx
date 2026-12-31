import PostsDashboardPage from "@/components/dashboard/posts";
import { verifySession } from "@/lib/dal";
import { redirect } from "next/navigation";

export default async function ManagedPostsPage() {
  const user = await verifySession();

  if (!user || !user.isAuth) {
    redirect("/auth/signin");
  }

  return <PostsDashboardPage />;
}
