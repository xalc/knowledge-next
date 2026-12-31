export function blobHost() {
  return process.env.BLOG_BLOB_HOST || "wdi971y1e0f2loaa.public.blob.vercel-storage.com";
}

const remoteHosts = new Set([
  "bing.biturl.top",
  "images.credly.com",
  "res.weread.qq.com",
  "cdn.weread.qq.com",
]);

export function isSiteImagePath(value: string): boolean {
  return value.startsWith("/") && !value.startsWith("//") && !/[\\\p{Cc}]/u.test(value);
}

/** Match the image sources supported by the public list and dashboard. */
export function isSupportedCoverUrl(value: string, dryRun = false): boolean {
  if (!value || isSiteImagePath(value)) return true;
  if (/[\\\p{Cc}]/u.test(value)) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return false;
  if (dryRun && url.hostname === "example.invalid") return true;
  if (remoteHosts.has(url.hostname)) return true;
  if (url.hostname.endsWith(".image.myqcloud.com")) return true;
  return (
    url.hostname === blobHost().toLowerCase() &&
    url.pathname.startsWith("/tt_images/") &&
    !url.search
  );
}
