import { verifySession } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { summaryFields, toDetail } from "@/lib/blogs/managed-post";
import { buildMarkdownArchive } from "@/lib/blogs/markdown-archive";

const privateHeaders = { "Cache-Control": "private, no-store" };

export async function GET() {
  const user = await verifySession();
  if (!user?.isAuth || !user.id) {
    return new Response("请先登录作者账号。", { status: 401, headers: privateHeaders });
  }
  try {
    // Formal copies only. A pending edit must never replace the published body in an export.
    const posts = await prisma.post.findMany({
      where: { userId: user.id },
      select: { ...summaryFields, status: true, postcontent: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    if (!posts.length)
      return new Response("没有可导出的正式文章。", { status: 404, headers: privateHeaders });
    const { bytes, warnings } = buildMarkdownArchive(posts.map(toDetail));
    return new Response(bytes, {
      headers: {
        ...privateHeaders,
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="posts-markdown.zip"',
        "X-Post-Count": String(posts.length),
        "X-Post-Warnings": String(warnings),
      },
    });
  } catch {
    return new Response("导出失败，请稍后重试。", { status: 500, headers: privateHeaders });
  }
}
