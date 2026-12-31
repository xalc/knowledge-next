import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettierRecommended from "eslint-plugin-prettier/recommended";

const eslintConfig = [
  ...nextVitals,
  ...nextTs,
  prettierRecommended,
  // 全局忽略（仅含 ignores 的对象在 flat config 中等价于 globalIgnores）
  {
    ignores: [
      ".next/**",
      "out/**",
      "build/**",
      "public/**",
      "scripts/**",
      "prisma/**",
      "next-env.d.ts",
    ],
  },
  {
    rules: {
      "@next/next/no-img-element": "off",
      // eslint-config-next@16 内置 eslint-plugin-react-hooks v7，新增规则暂降级为 warn，
      // 相关 React 写法修复留待后续单独处理（见升级报告）
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/purity": "warn",
    },
  },
];

export default eslintConfig;
