import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    include: ["src/**/*.e2e.spec.ts"],
    exclude: ["node_modules", "build", "dist"],
    environment: "node",
    testTimeout: 30000,
  },
});
