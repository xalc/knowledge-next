import path from "node:path";
import fs from "node:fs/promises";
import { NextResponse } from "next/server";

const imageTypes = new Map([
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".gif", "image/gif"],
  [".webp", "image/webp"],
]);

function isImage(file: Buffer, contentType: string) {
  if (contentType === "image/png")
    return file.subarray(0, 8).toString("hex") === "89504e470d0a1a0a";
  if (contentType === "image/jpeg") return file.subarray(0, 3).toString("hex") === "ffd8ff";
  if (contentType === "image/gif") return /^GIF8[79]a$/.test(file.subarray(0, 6).toString("ascii"));
  return (
    file.subarray(0, 4).toString("ascii") === "RIFF" &&
    file.subarray(8, 12).toString("ascii") === "WEBP"
  );
}

export async function GET(request: Request) {
  const src = new URL(request.url).searchParams.get("src");
  if (!src) return NextResponse.json({ error: 'Missing "src" query parameter' }, { status: 400 });

  // Markdown image references may themselves be percent-encoded.
  let imagePath: string;
  try {
    imagePath = decodeURIComponent(src);
  } catch {
    return NextResponse.json({ error: "Invalid image path" }, { status: 400 });
  }
  if (
    path.isAbsolute(imagePath) ||
    /[\\\0]/.test(imagePath) ||
    imagePath.split("/").includes("..")
  ) {
    return NextResponse.json({ error: "Invalid image path" }, { status: 400 });
  }

  const contentType = imageTypes.get(path.extname(imagePath).toLowerCase());
  if (!contentType) return NextResponse.json({ error: "Unsupported image type" }, { status: 415 });

  try {
    const root = await fs.realpath(path.join(process.cwd(), "src", "notes"));
    const filePath = await fs.realpath(path.join(root, imagePath));
    const relative = path.relative(root, filePath);
    if (
      !relative ||
      relative === ".." ||
      relative.startsWith(`..${path.sep}`) ||
      path.isAbsolute(relative)
    ) {
      return NextResponse.json({ error: "Image not found or inaccessible" }, { status: 404 });
    }
    if (!(await fs.stat(filePath)).isFile()) {
      return NextResponse.json({ error: "Image not found or inaccessible" }, { status: 404 });
    }

    const file = await fs.readFile(filePath);
    if (!isImage(file, contentType)) {
      return NextResponse.json({ error: "Invalid image content" }, { status: 415 });
    }
    return new NextResponse(new Uint8Array(file), {
      headers: { "Content-Type": contentType, "X-Content-Type-Options": "nosniff" },
    });
  } catch {
    return NextResponse.json({ error: "Image not found or inaccessible" }, { status: 404 });
  }
}
