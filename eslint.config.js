import js from "@eslint/js";
import globals from "globals";
import react from "eslint-plugin-react";
export default [
  {
    ignores: [
      "dist/**",
      "runtime/**",
      "src-tauri/**",
      "node_modules/**",
      "scripts/**",
    ],
  },
  {
    files: ["src/**/*.{js,jsx}"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser },
    },
    plugins: { react },
    rules: {
      ...js.configs.recommended.rules,
      "no-unused-vars": "off",
      "react/jsx-no-undef": "error",
      "react/jsx-key": "error",
    },
  },
  {
    files: ["src/**/*.test.js"],
    languageOptions: { globals: { ...globals.node } },
  },
];
