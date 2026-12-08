import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "pawplacer-sdk": fileURLToPath(
        new URL("./src/index.ts", import.meta.url),
      ),
    },
  },
  test: {
    globals: true,
    restoreMocks: true,
    include: ["__tests__/**/*.test.ts"],
  },
});
