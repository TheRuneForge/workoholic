import js from "@eslint/js";
import globals from "globals";
import security from "eslint-plugin-security";
import tseslint from "typescript-eslint";

const typedApplicationFiles = ["apps/web/src/**/*.ts"];
const typedApplicationIgnores = ["**/*.test.ts", "apps/web/src/automation-workflow.ts"];
const typescriptFiles = ["**/*.{ts,tsx,mts,cts}"];

export default tseslint.config(
  {
    ignores: [
      "node_modules/**",
      ".wrangler/**",
      "coverage/**",
      "dist/**",
      "site/**",
      ".venv*/**",
      "apps/web/worker-configuration.d.ts",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended.map((config) => ({
    ...config,
    files: typescriptFiles,
  })),
  security.configs.recommended,
  {
    files: typescriptFiles,
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
  {
    files: ["**/*.{js,mjs,cjs,ts,mts,cts}"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: {
        ...globals.browser,
        ...globals.node,
        ...globals.serviceworker,
      },
    },
    rules: {
      "no-unexpected-multiline": "error",
      "no-useless-assignment": "error",
      "preserve-caught-error": "error",
      "no-useless-escape": "error",
      "no-constant-binary-expression": "error",
      "no-duplicate-imports": "error",
      "no-promise-executor-return": "error",
      "no-template-curly-in-string": "error",
      "require-atomic-updates": "error",
    },
  },
  ...tseslint.configs.recommendedTypeChecked.map((config) => ({
    ...config,
    files: typedApplicationFiles,
    ignores: typedApplicationIgnores,
  })),
  ...tseslint.configs.stylisticTypeChecked.map((config) => ({
    ...config,
    files: typedApplicationFiles,
    ignores: typedApplicationIgnores,
  })),
  {
    files: typedApplicationFiles,
    ignores: typedApplicationIgnores,
    languageOptions: {
      parserOptions: {
        projectService: true,
      },
    },
  },
);
