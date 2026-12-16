// Flat ESLint config (ESLint 9 no longer reads .eslintrc files, and Next 16
// removed `next lint`). Equivalent to the old `extends: next/core-web-vitals`.
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";

export default defineConfig([
  ...nextVitals,
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "node_modules/**",
    // Vendored third-party builds: minified, not our code style.
    "src/lib/exporter/vendor/**",
  ]),
]);
