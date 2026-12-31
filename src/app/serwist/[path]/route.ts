import { createSerwistRoute } from "@serwist/turbopack";

export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } = createSerwistRoute(
  {
    swSrc: "src/app/sw.ts",
    // 使用原生 esbuild，避免构建时回退到 esbuild-wasm
    useNativeEsbuild: true,
  },
);
