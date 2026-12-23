import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTypeScript,
  globalIgnores([".next/**", "apps/web/.next/**", "apps/extension/.output/**", "apps/extension/.wxt/**", "**/test-results/**", "**/playwright-report/**", "out/**", "coverage/**", "node_modules/**", "next-env.d.ts"]),
  { rules: { "@next/next/no-html-link-for-pages": "off" } },
]);
