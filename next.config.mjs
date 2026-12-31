import { withSerwist } from "@serwist/turbopack";

const nextConfig = {
  devIndicators: false,
  transpilePackages: ["next-mdx-remote"],
  images: {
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
