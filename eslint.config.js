import eslint from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: ["frontend/**", "programs/**", "docs/**", "design-reference/**", "node_modules/**", "package-lock.json"],
  },
  eslint.configs.recommended,
  tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // Log lines and error strings already interpolate amounts. `allowNumber`
      // covers number and bigint (the rule treats bigint as number-like).
      "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
      // Interfaces and fakes are `async` so they return a Promise even when the
      // body already has the value. Dropping `async` would turn a rejection
      // into a thrown exception.
      "@typescript-eslint/require-await": "off",
      // Callbacks such as `() => console.log(...)` and `() => clearInterval(timer)`
      // are returned as-is. The void return is the point.
      "@typescript-eslint/no-confusing-void-expression": "off",
      // Several checks guard persisted JSON and a `stopped` flag that the
      // control-flow analysis marks as unreachable. The bytes on disk are not
      // the type, so the checks stay.
      "@typescript-eslint/no-unnecessary-condition": "off",
      // libsql rows are untyped records. `String(row.field)` is the coercion
      // the waitlist store already uses.
      "@typescript-eslint/no-base-to-string": "off",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrorsIgnorePattern: "^_" },
      ],
      // `get<T>(): Promise<{ data: T }>` names the response for the caller.
      // The parameter is not inferred from an argument, which is the point.
      "@typescript-eslint/no-unnecessary-type-parameters": "off",
    },
  },
  {
    files: ["**/*.test.ts"],
    rules: {
      // `node:test`'s `test()` returns a promise the runner keeps.
      "@typescript-eslint/no-floating-promises": "off",
      // A fixture asserts a value the setup just produced.
      "@typescript-eslint/no-non-null-assertion": "off",
      "@typescript-eslint/no-unnecessary-type-assertion": "off",
      "@typescript-eslint/restrict-template-expressions": "off",
      "@typescript-eslint/no-unsafe-assignment": "off",
      "@typescript-eslint/no-unsafe-argument": "off",
      "@typescript-eslint/no-unsafe-member-access": "off",
      "@typescript-eslint/no-unsafe-return": "off",
    },
  },
  {
    files: ["**/*.js"],
    extends: [tseslint.configs.disableTypeChecked],
  },
);
