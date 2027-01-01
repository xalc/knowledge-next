/**
 * 检查并迁移 PostContent 中遗留的 type:"image" 节点到 type:"imageBlock"
 *
 * 用法: npx tsx scripts/migrate-image-nodes.ts [--dry-run]
 *
 * 背景: 移除默认 Image 扩展后，DB 中若存在 type:"image" 节点会渲染丢失。
 * 此脚本递归遍历 PostContent.content JSON，把 type:"image" 转成 type:"imageBlock"，
 * 并保留 src 属性。迁移只创建待审核草稿，不覆盖已有草稿或正式内容。
 */
import { PrismaClient, type Prisma } from "@prisma/client";

const prisma = new PrismaClient();
const dryRun = process.argv.includes("--dry-run");

interface TiptapNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: TiptapNode[];
  marks?: TiptapNode[];
  text?: string;
}

function migrateNode(node: TiptapNode): { node: TiptapNode; changed: boolean } {
  let changed = false;
  if (node.type === "image") {
    changed = true;
    node = {
      ...node,
      type: "imageBlock",
      attrs: {
        src: node.attrs?.src ?? "",
        width: "100%",
        align: "center",
        alt: node.attrs?.alt,
      },
    };
  }
  if (node.content) {
    const migrated = node.content.map(child => migrateNode(child));
    if (migrated.some(m => m.changed)) changed = true;
    node = { ...node, content: migrated.map(m => m.node) };
  }
  return { node, changed };
}

async function main() {
  const posts = await prisma.post.findMany({ include: { postcontent: true } });
  let totalChanged = 0;
  for (const post of posts) {
    const body = post.postcontent;
    if (body.format === "markdown" || (!body.format && typeof body.markdown === "string")) continue;
    const content = body.content as TiptapNode;
    if (!content || typeof content !== "object") continue;
    const { node, changed } = migrateNode(content);
    if (!changed) continue;
    const { id, userId, updatedAt, slug, title, description, cover, metadata, provenance } = post;
    if (await prisma.postDraft.findUnique({ where: { id } })) {
      console.log(`[跳过已有草稿] Post id=${id}`);
      continue;
    }
    if (!dryRun) {
      await prisma.$transaction(async tx => {
        if (!(await tx.post.findFirst({ where: { id, userId, updatedAt } })))
          throw new Error("文章已更新，请重试");
        await tx.postDraft.create({
          data: {
            id,
            userId,
            slug,
            title,
            description,
            cover,
            metadata,
            provenance,
            baseUpdatedAt: updatedAt,
            updatedAt: new Date(Math.max(Date.now(), updatedAt.getTime() + 1)),
            format: body.format,
            markdown: body.markdown,
            content: node as unknown as Prisma.InputJsonValue,
          },
        });
      });
    }
    totalChanged++;
    console.log(`[待审核] Post id=${id}`);
  }

  console.log(
    dryRun
      ? `[dry-run] 发现 ${totalChanged} 篇文章含 type:"image" 节点，需迁移`
      : `[完成] 生成 ${totalChanged} 份迁移草稿，请在后台审核`,
  );
}

main()
  .catch(error => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
