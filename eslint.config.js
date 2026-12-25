/** Beside the compiler, which already refuses names nobody uses: what it cannot see. `npm run lint` is clean, warnings too. */
import js from "@eslint/js";
import hooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist/**", "dist-surface/**", "dist-demo/**", "node_modules/**", "public/**", "playwright-report/**", "test-results/**"] },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    linterOptions: { reportUnusedDisableDirectives: "error" },
    rules: { "@typescript-eslint/no-unused-vars": ["error", { ignoreRestSiblings: true }] },
  },
  { files: ["**/*.{js,mjs}"], languageOptions: { globals: { Buffer: "readonly", console: "readonly", process: "readonly", URL: "readonly", setTimeout: "readonly", fetch: "readonly" } } },
  { files: ["src/**/*.{ts,tsx}"], plugins: { "react-hooks": hooks }, rules: { "react-hooks/rules-of-hooks": "error", "react-hooks/exhaustive-deps": "error" } },
);
