import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/image/route";

const png = Buffer.from("89504e470d0a1a0a", "hex");
let directory: string;

function request(src: string) {
  const params = new URLSearchParams({ src });
  return GET(new Request("http://localhost/api/image?" + params));
}

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "note-image-"));
  const notes = join(directory, "src", "notes");
  mkdirSync(join(notes, "图片"), { recursive: true });
  writeFileSync(join(notes, "图片", "a b.png"), png);
  writeFileSync(join(notes, "disguised.png"), "not an image");
  writeFileSync(join(directory, "outside.png"), png);
  writeFileSync(join(directory, "outside.txt"), "synthetic marker");
  symlinkSync(join(directory, "outside.png"), join(notes, "external.png"));
  vi.spyOn(process, "cwd").mockReturnValue(directory);
});

afterEach(() => {
  vi.restoreAllMocks();
  rmSync(directory, { recursive: true, force: true });
});

describe("note image access", () => {
  it("serves an encoded image within notes with an explicit image MIME type", async () => {
    const response = await request(encodeURI("图片/a b.png"));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(Buffer.from(await response.arrayBuffer())).toEqual(png);
  });

  it.each([
    "../../outside.txt",
    "../../outside.png",
    "%2e%2e/%2e%2e/outside.png",
    "/outside.png",
    "..\\outside.png",
    "%",
  ])("rejects unsafe path %s", async src => expect((await request(src)).status).toBe(400));

  it("rejects an image symlink that escapes notes", async () => {
    expect((await request("external.png")).status).toBe(404);
  });

  it("rejects non-image extensions and disguised files", async () => {
    expect((await request("notes.md")).status).toBe(415);
    expect((await request("disguised.png")).status).toBe(415);
  });
});
