import { handleAiPostListRequest, handleAiPostRequest } from "@/lib/blogs/ai-post";

export const runtime = "nodejs";

export async function GET(request: Request) {
  return handleAiPostListRequest(request);
}

export async function POST(request: Request) {
  return handleAiPostRequest(request);
}
