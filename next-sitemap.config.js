/** @type {import('next-sitemap').IConfig} */
module.exports = {
  siteUrl: process.env.PRODUCT_DOMAIN || "https://blog.huntx.cn",
  generateRobotsTxt: true, // (optional)
  // Serwist 的 service worker 路由（/serwist/sw.js 等）不需要进 sitemap
  exclude: ["/serwist/*"],
};
