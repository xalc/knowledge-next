import { withSerwist } from "@serwist/turbopack";

const nextConfig = {
  devIndicators: false,
  transpilePackages: ["next-mdx-remote"],
  images: {
    // 本地开发时 DNS 走代理 fake-IP（198.18.0.0/15），Next 会拦截外链图片，
    // 且拉取 Blob 原图常超过优化器 7s 上游超时。开发环境直接让浏览器加载原图，生产保持默认优化。
    unoptimized: process.env.NODE_ENV !== "production",
    // Next.js 16 起，本地图片带 query string 需显式声明（MDX 图片走 /api/image?src=...）
    localPatterns: [
      {
        pathname: "/api/image",
      },
    ],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "bing.biturl.top",
      },
      {
        hostname: "images.credly.com",
        protocol: "https",
      },
      {
        hostname: "res.weread.qq.com",
        protocol: "https",
      },

      {
        hostname: "cdn.weread.qq.com",
        protocol: "https",
      },
      {
        protocol: "https",
        hostname: "*.image.myqcloud.com",
      },
      {
        protocol: "https",
        hostname: process.env.BLOG_BLOB_HOST || "wdi971y1e0f2loaa.public.blob.vercel-storage.com",
        port: "",
        pathname: "/tt_images/**",
        search: "",
      },
    ],
  },
};

export default withSerwist(nextConfig);
