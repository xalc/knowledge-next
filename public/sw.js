if (!self.define) {
  let e,
    s = {};
  const c = (c, a) => (
    (c = new URL(c + ".js", a).href),
    s[c] ||
      new Promise(s => {
        if ("document" in self) {
          const e = document.createElement("script");
          (e.src = c), (e.onload = s), document.head.appendChild(e);
        } else (e = c), importScripts(c), s();
      }).then(() => {
        let e = s[c];
        if (!e) throw new Error(`Module ${c} didn’t register its module`);
        return e;
      })
  );
  self.define = (a, i) => {
    const n = e || ("document" in self ? document.currentScript.src : "") || location.href;
    if (s[n]) return;
    let t = {};
    const r = e => c(e, n),
      f = { module: { uri: n }, exports: t, require: r };
    s[n] = Promise.all(a.map(e => f[e] || r(e))).then(e => (i(...e), t));
  };
}
define(["./workbox-e9849328"], function (e) {
  "use strict";
  importScripts(),
    self.skipWaiting(),
    e.clientsClaim(),
    e.precacheAndRoute(
      [
        {
          url: "/_next/static/8wPG7a31RS-gmMmlYqMEQ/_buildManifest.js",
          revision: "fa2ba73df7fec9b5590ba0f21a22a573",
        },
        {
          url: "/_next/static/8wPG7a31RS-gmMmlYqMEQ/_ssgManifest.js",
          revision: "b6652df95db52feb4daf4eca35380933",
        },
        { url: "/_next/static/chunks/1423-92d7071db713b6e4.js", revision: "92d7071db713b6e4" },
        { url: "/_next/static/chunks/1608-f0abd17e097b2b2e.js", revision: "f0abd17e097b2b2e" },
        { url: "/_next/static/chunks/217-7713b439bf8ebd97.js", revision: "7713b439bf8ebd97" },
        { url: "/_next/static/chunks/2960494e-4d999b4ba8a38844.js", revision: "4d999b4ba8a38844" },
        { url: "/_next/static/chunks/2a9a6835-1fc641f0e38ef723.js", revision: "1fc641f0e38ef723" },
        { url: "/_next/static/chunks/3113-a6a58154aaff5e17.js", revision: "a6a58154aaff5e17" },
        { url: "/_next/static/chunks/3347-f09091809f3f3b19.js", revision: "f09091809f3f3b19" },
        { url: "/_next/static/chunks/3538-d41b8063a68ec7cf.js", revision: "d41b8063a68ec7cf" },
        { url: "/_next/static/chunks/3693-f0224e3a7cb64ee2.js", revision: "f0224e3a7cb64ee2" },
        { url: "/_next/static/chunks/3751-4aa1927349167f1e.js", revision: "4aa1927349167f1e" },
        { url: "/_next/static/chunks/3c812832-c248547390ada745.js", revision: "c248547390ada745" },
        { url: "/_next/static/chunks/441-798dc5795ed4c277.js", revision: "798dc5795ed4c277" },
        { url: "/_next/static/chunks/4744-27f5bf474b8ebf9c.js", revision: "27f5bf474b8ebf9c" },
        { url: "/_next/static/chunks/4adf0d75-062158bf818609dd.js", revision: "062158bf818609dd" },
        { url: "/_next/static/chunks/5206-e62a29b3685b7be8.js", revision: "e62a29b3685b7be8" },
        { url: "/_next/static/chunks/5291-dd4a948bba0a3544.js", revision: "dd4a948bba0a3544" },
        { url: "/_next/static/chunks/5626-8f38316d06545413.js", revision: "8f38316d06545413" },
        { url: "/_next/static/chunks/5759-2b3124e0be42dcf2.js", revision: "2b3124e0be42dcf2" },
        { url: "/_next/static/chunks/5940-de87367e3c1b192d.js", revision: "de87367e3c1b192d" },
        { url: "/_next/static/chunks/6027-605387b26cc34378.js", revision: "605387b26cc34378" },
        { url: "/_next/static/chunks/6251-ea7d5814a7583cc0.js", revision: "ea7d5814a7583cc0" },
        { url: "/_next/static/chunks/6574-067a7183e4b487af.js", revision: "067a7183e4b487af" },
        { url: "/_next/static/chunks/6613-2b11475ed01c8324.js", revision: "2b11475ed01c8324" },
        { url: "/_next/static/chunks/7715-6cf8fc3b74015336.js", revision: "6cf8fc3b74015336" },
        { url: "/_next/static/chunks/8013-1e1ac5e781b3d04f.js", revision: "1e1ac5e781b3d04f" },
        { url: "/_next/static/chunks/8054-2c72f4f2020862a7.js", revision: "2c72f4f2020862a7" },
        { url: "/_next/static/chunks/8947-70fe03d8b2fb13c6.js", revision: "70fe03d8b2fb13c6" },
        { url: "/_next/static/chunks/9221-dc87ad6deb78ae0d.js", revision: "dc87ad6deb78ae0d" },
        { url: "/_next/static/chunks/9412-c958f3e0121435ff.js", revision: "c958f3e0121435ff" },
        { url: "/_next/static/chunks/9787-b7b10950f45bb4cd.js", revision: "b7b10950f45bb4cd" },
        {
          url: "/_next/static/chunks/app/_not-found/page-ba84ce45376f5c1b.js",
          revision: "ba84ce45376f5c1b",
        },
        {
          url: "/_next/static/chunks/app/about/page-e60376f3b4e30ea4.js",
          revision: "e60376f3b4e30ea4",
        },
        {
          url: "/_next/static/chunks/app/api/chat/route-e370331ebfbcc023.js",
          revision: "e370331ebfbcc023",
        },
        {
          url: "/_next/static/chunks/app/api/dashboard/route-e370331ebfbcc023.js",
          revision: "e370331ebfbcc023",
        },
        {
          url: "/_next/static/chunks/app/api/greeting/route-e370331ebfbcc023.js",
          revision: "e370331ebfbcc023",
        },
        {
          url: "/_next/static/chunks/app/api/image/route-e370331ebfbcc023.js",
          revision: "e370331ebfbcc023",
        },
        {
          url: "/_next/static/chunks/app/api/reading/insights/route-e370331ebfbcc023.js",
          revision: "e370331ebfbcc023",
        },
        {
          url: "/_next/static/chunks/app/api/skills-agent/route-e370331ebfbcc023.js",
          revision: "e370331ebfbcc023",
        },
        {
          url: "/_next/static/chunks/app/api/skills/reading/route-e370331ebfbcc023.js",
          revision: "e370331ebfbcc023",
        },
        {
          url: "/_next/static/chunks/app/api/tags/route-e370331ebfbcc023.js",
          revision: "e370331ebfbcc023",
        },
        {
          url: "/_next/static/chunks/app/api/upload/route-e370331ebfbcc023.js",
          revision: "e370331ebfbcc023",
        },
        {
          url: "/_next/static/chunks/app/auth/layout-e370331ebfbcc023.js",
          revision: "e370331ebfbcc023",
        },
        {
          url: "/_next/static/chunks/app/auth/signin/page-b95fce6f8cc1256b.js",
          revision: "b95fce6f8cc1256b",
        },
        {
          url: "/_next/static/chunks/app/auth/signup/page-5c60bdf58a56a3f3.js",
          revision: "5c60bdf58a56a3f3",
        },
        {
          url: "/_next/static/chunks/app/badges/page-690bf3f47bf26642.js",
          revision: "690bf3f47bf26642",
        },
        {
          url: "/_next/static/chunks/app/blogs/%5Bslug%5D/loading-e370331ebfbcc023.js",
          revision: "e370331ebfbcc023",
        },
        {
          url: "/_next/static/chunks/app/blogs/%5Bslug%5D/page-d85e6109cf2c8cc5.js",
          revision: "d85e6109cf2c8cc5",
        },
        {
          url: "/_next/static/chunks/app/blogs/error-572346c9947db0f1.js",
          revision: "572346c9947db0f1",
        },
        {
          url: "/_next/static/chunks/app/blogs/loading-e370331ebfbcc023.js",
          revision: "e370331ebfbcc023",
        },
        {
          url: "/_next/static/chunks/app/blogs/new/page-a5af3a2ed603fa0c.js",
          revision: "a5af3a2ed603fa0c",
        },
        {
          url: "/_next/static/chunks/app/blogs/page-29e2ffbb4948feca.js",
          revision: "29e2ffbb4948feca",
        },
        {
          url: "/_next/static/chunks/app/blogs/sitemap/%5B__metadata_id__%5D/route-e370331ebfbcc023.js",
          revision: "e370331ebfbcc023",
        },
        {
          url: "/_next/static/chunks/app/dashboard/layout-e370331ebfbcc023.js",
          revision: "e370331ebfbcc023",
        },
        {
          url: "/_next/static/chunks/app/dashboard/page-53f03d3eb58bb181.js",
          revision: "53f03d3eb58bb181",
        },
        {
          url: "/_next/static/chunks/app/docs/%5Bslug%5D/error-a52e872889d798e3.js",
          revision: "a52e872889d798e3",
        },
        {
          url: "/_next/static/chunks/app/docs/%5Bslug%5D/loading-e370331ebfbcc023.js",
          revision: "e370331ebfbcc023",
        },
        {
          url: "/_next/static/chunks/app/docs/%5Bslug%5D/not-found-0b5a1e3c5e42af05.js",
          revision: "0b5a1e3c5e42af05",
        },
        {
          url: "/_next/static/chunks/app/docs/%5Bslug%5D/page-bc0ff10f557a9d41.js",
          revision: "bc0ff10f557a9d41",
        },
        {
          url: "/_next/static/chunks/app/docs/layout-d68fed718601d263.js",
          revision: "d68fed718601d263",
        },
        {
          url: "/_next/static/chunks/app/docs/loading-e370331ebfbcc023.js",
          revision: "e370331ebfbcc023",
        },
        {
          url: "/_next/static/chunks/app/docs/page-bc0ff10f557a9d41.js",
          revision: "bc0ff10f557a9d41",
        },
        {
          url: "/_next/static/chunks/app/docs/sitemap/%5B__metadata_id__%5D/route-e370331ebfbcc023.js",
          revision: "e370331ebfbcc023",
        },
        {
          url: "/_next/static/chunks/app/layout-205f0c5b6e48912c.js",
          revision: "205f0c5b6e48912c",
        },
        { url: "/_next/static/chunks/app/page-391632611f8dfc12.js", revision: "391632611f8dfc12" },
        {
          url: "/_next/static/chunks/app/reading/layout-e370331ebfbcc023.js",
          revision: "e370331ebfbcc023",
        },
        {
          url: "/_next/static/chunks/app/reading/loading-e370331ebfbcc023.js",
          revision: "e370331ebfbcc023",
        },
        {
          url: "/_next/static/chunks/app/reading/page-6d0d3a986378bacc.js",
          revision: "6d0d3a986378bacc",
        },
        {
          url: "/_next/static/chunks/app/reading/stats/page-faaae5d3710fe4d4.js",
          revision: "faaae5d3710fe4d4",
        },
        {
          url: "/_next/static/chunks/app/test/page-e370331ebfbcc023.js",
          revision: "e370331ebfbcc023",
        },
        {
          url: "/_next/static/chunks/app/utils/calendar/page-0f0d581eeefd94ba.js",
          revision: "0f0d581eeefd94ba",
        },
        {
          url: "/_next/static/chunks/app/utils/chat/page-ed68e5cbc6334ef4.js",
          revision: "ed68e5cbc6334ef4",
        },
        {
          url: "/_next/static/chunks/app/utils/demo/page-e370331ebfbcc023.js",
          revision: "e370331ebfbcc023",
        },
        {
          url: "/_next/static/chunks/app/utils/layout-e370331ebfbcc023.js",
          revision: "e370331ebfbcc023",
        },
        {
          url: "/_next/static/chunks/app/utils/page-0b5a1e3c5e42af05.js",
          revision: "0b5a1e3c5e42af05",
        },
        {
          url: "/_next/static/chunks/app/utils/skills-reading/page-a1051fcb6b123453.js",
          revision: "a1051fcb6b123453",
        },
        {
          url: "/_next/static/chunks/app/utils/skills/page-6f72586bc06aa81f.js",
          revision: "6f72586bc06aa81f",
        },
        {
          url: "/_next/static/chunks/app/utils/status/page-e370331ebfbcc023.js",
          revision: "e370331ebfbcc023",
        },
        {
          url: "/_next/static/chunks/app/utils/theme/page-190f55144357ff5e.js",
          revision: "190f55144357ff5e",
        },
        {
          url: "/_next/static/chunks/app/utils/timeline/page-e38a436c74482ab9.js",
          revision: "e38a436c74482ab9",
        },
        { url: "/_next/static/chunks/b27dc69b-6e3acd1ab7ff18e6.js", revision: "6e3acd1ab7ff18e6" },
        { url: "/_next/static/chunks/e6502385-97b4f091cc7a0680.js", revision: "97b4f091cc7a0680" },
        { url: "/_next/static/chunks/framework-5f1defd2fcbea385.js", revision: "5f1defd2fcbea385" },
        { url: "/_next/static/chunks/main-1fbcd282e9a2e94a.js", revision: "1fbcd282e9a2e94a" },
        { url: "/_next/static/chunks/main-app-322d85558710bb90.js", revision: "322d85558710bb90" },
        {
          url: "/_next/static/chunks/pages/_app-d66a5be38ece37f5.js",
          revision: "d66a5be38ece37f5",
        },
        {
          url: "/_next/static/chunks/pages/_error-c84a28de3e5c5c19.js",
          revision: "c84a28de3e5c5c19",
        },
        {
          url: "/_next/static/chunks/polyfills-42372ed130431b0a.js",
          revision: "846118c33b2c0e922d7b3a7676f81f6f",
        },
        { url: "/_next/static/chunks/webpack-8bf9fd10cb4ae0be.js", revision: "8bf9fd10cb4ae0be" },
        { url: "/_next/static/css/71dfaf6b4ecddfb5.css", revision: "71dfaf6b4ecddfb5" },
        { url: "/_next/static/css/7b5e77224990aa55.css", revision: "7b5e77224990aa55" },
        {
          url: "/_next/static/media/HX-dark.88b1a7cc.svg",
          revision: "524f11c33290e3c8748b7aea91fcb69e",
        },
        {
          url: "/_next/static/media/HX.474effa7.svg",
          revision: "9e9ceac8c5389f5774962151f666e571",
        },
        {
          url: "/_next/static/media/credly.3f572fce.svg",
          revision: "2acb0a185a1a83f2c7c8792c99ca3058",
        },
        { url: "/favor/apple-touch-icon.png", revision: "7bfc2eb15c4e194d362a299268c797e9" },
        { url: "/favor/favicon-96x96.png", revision: "7d193cb73ca32c1bfc5e3fd485de3ad4" },
        { url: "/favor/favicon.ico", revision: "2a7c926ffed86cc301dbb8f5ae049015" },
        { url: "/favor/favicon.svg", revision: "7143a63ef623bf4ad2918a4b5cb157bf" },
        { url: "/favor/screenshot.png", revision: "0b0d29715de47d131a5dd37785327658" },
        { url: "/favor/site.webmanifest", revision: "cbdcc340466625a84c88bfc32c972c5f" },
        {
          url: "/favor/web-app-manifest-192x192.png",
          revision: "5415fbd9f145461ab9b199558964d895",
        },
        {
          url: "/favor/web-app-manifest-512x512.png",
          revision: "bf416384bfe5e420d313d256e9523b11",
        },
        { url: "/holidays/2025.json", revision: "1616f377cccdc827ba1a6f930ec5c29e" },
        { url: "/holidays/2026.json", revision: "466089572ef3a209507aad82d91f4a75" },
        { url: "/images/HX-dark.svg", revision: "524f11c33290e3c8748b7aea91fcb69e" },
        { url: "/images/HX.svg", revision: "9e9ceac8c5389f5774962151f666e571" },
        { url: "/images/credly.svg", revision: "2acb0a185a1a83f2c7c8792c99ca3058" },
        { url: "/images/favor.svg", revision: "09c4c92df9cc061a52c42b3d35ceb1b3" },
        { url: "/images/span.svg", revision: "67d461640d384058d25c562400ee6700" },
        { url: "/manifest.json", revision: "77a6fd8b4a64c2b2bfa27a9dfe8e267e" },
        { url: "/robots.txt", revision: "0fc71ac6389fed8aefd7d7924b0e9397" },
        { url: "/sitemap-0.xml", revision: "918a44567696232c13dac1f5dc3d07fb" },
        { url: "/sitemap.xml", revision: "17d9b11dfb2cb607e8799524922a6957" },
      ],
      { ignoreURLParametersMatching: [] },
    ),
    e.cleanupOutdatedCaches(),
    e.registerRoute(
      "/",
      new e.NetworkFirst({
        cacheName: "start-url",
        plugins: [
          {
            cacheWillUpdate: async ({ request: e, response: s, event: c, state: a }) =>
              s && "opaqueredirect" === s.type
                ? new Response(s.body, { status: 200, statusText: "OK", headers: s.headers })
                : s,
          },
        ],
      }),
      "GET",
    ),
    e.registerRoute(
      /^https:\/\/fonts\.(?:gstatic)\.com\/.*/i,
      new e.CacheFirst({
        cacheName: "google-fonts-webfonts",
        plugins: [new e.ExpirationPlugin({ maxEntries: 4, maxAgeSeconds: 31536e3 })],
      }),
      "GET",
    ),
    e.registerRoute(
      /^https:\/\/fonts\.(?:googleapis)\.com\/.*/i,
      new e.StaleWhileRevalidate({
        cacheName: "google-fonts-stylesheets",
        plugins: [new e.ExpirationPlugin({ maxEntries: 4, maxAgeSeconds: 604800 })],
      }),
      "GET",
    ),
    e.registerRoute(
      /\.(?:eot|otf|ttc|ttf|woff|woff2|font.css)$/i,
      new e.StaleWhileRevalidate({
        cacheName: "static-font-assets",
        plugins: [new e.ExpirationPlugin({ maxEntries: 4, maxAgeSeconds: 604800 })],
      }),
      "GET",
    ),
    e.registerRoute(
      /\.(?:jpg|jpeg|gif|png|svg|ico|webp)$/i,
      new e.StaleWhileRevalidate({
        cacheName: "static-image-assets",
        plugins: [new e.ExpirationPlugin({ maxEntries: 64, maxAgeSeconds: 86400 })],
      }),
      "GET",
    ),
    e.registerRoute(
      /\/_next\/image\?url=.+$/i,
      new e.StaleWhileRevalidate({
        cacheName: "next-image",
        plugins: [new e.ExpirationPlugin({ maxEntries: 64, maxAgeSeconds: 86400 })],
      }),
      "GET",
    ),
    e.registerRoute(
      /\.(?:mp3|wav|ogg)$/i,
      new e.CacheFirst({
        cacheName: "static-audio-assets",
        plugins: [
          new e.RangeRequestsPlugin(),
          new e.ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 86400 }),
        ],
      }),
      "GET",
    ),
    e.registerRoute(
      /\.(?:mp4)$/i,
      new e.CacheFirst({
        cacheName: "static-video-assets",
        plugins: [
          new e.RangeRequestsPlugin(),
          new e.ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 86400 }),
        ],
      }),
      "GET",
    ),
    e.registerRoute(
      /\.(?:js)$/i,
      new e.StaleWhileRevalidate({
        cacheName: "static-js-assets",
        plugins: [new e.ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 86400 })],
      }),
      "GET",
    ),
    e.registerRoute(
      /\.(?:css|less)$/i,
      new e.StaleWhileRevalidate({
        cacheName: "static-style-assets",
        plugins: [new e.ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 86400 })],
      }),
      "GET",
    ),
    e.registerRoute(
      /\/_next\/data\/.+\/.+\.json$/i,
      new e.StaleWhileRevalidate({
        cacheName: "next-data",
        plugins: [new e.ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 86400 })],
      }),
      "GET",
    ),
    e.registerRoute(
      /\.(?:json|xml|csv)$/i,
      new e.NetworkFirst({
        cacheName: "static-data-assets",
        plugins: [new e.ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 86400 })],
      }),
      "GET",
    ),
    e.registerRoute(
      ({ url: e }) => {
        if (!(self.origin === e.origin)) return !1;
        const s = e.pathname;
        return !s.startsWith("/api/auth/") && !!s.startsWith("/api/");
      },
      new e.NetworkFirst({
        cacheName: "apis",
        networkTimeoutSeconds: 10,
        plugins: [new e.ExpirationPlugin({ maxEntries: 16, maxAgeSeconds: 86400 })],
      }),
      "GET",
    ),
    e.registerRoute(
      ({ url: e }) => {
        if (!(self.origin === e.origin)) return !1;
        return !e.pathname.startsWith("/api/");
      },
      new e.NetworkFirst({
        cacheName: "others",
        networkTimeoutSeconds: 10,
        plugins: [new e.ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 86400 })],
      }),
      "GET",
    ),
    e.registerRoute(
      ({ url: e }) => !(self.origin === e.origin),
      new e.NetworkFirst({
        cacheName: "cross-origin",
        networkTimeoutSeconds: 10,
        plugins: [new e.ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 3600 })],
      }),
      "GET",
    );
});
