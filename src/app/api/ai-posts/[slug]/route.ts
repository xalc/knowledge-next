import { handleAiPostDetailRequest, handleAiPostPatchRequest } from "@/lib/blogs/ai-post";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ slug: string }> };

export async function GET(request: Request, context: RouteContext) {
  const { slug } = await context.params;
  return handleAiPostDetailRequest(slug, request);
}

export async function PATCH(request: Request, context: RouteContext) {
  const { slug } = await context.params;
  return handleAiPostPatchRequest(request, slug);
}
