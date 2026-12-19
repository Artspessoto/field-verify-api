import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    include: ["src/**/*.spec.ts"],
    exclude: ["node_modules", "build", "dist", "src/**/*.e2e.spec.ts"],
    environment: "node",
    coverage: {
      provider: "v8",
      include: ["src/modules/**/*.ts", "src/infra/security/**/*.ts", "src/shared/**/*.ts"],
      exclude: [
        "src/**/*.spec.ts",
        "src/**/prisma-*.ts",
        "src/**/*.docs.ts",
      ],
    },
  },
});
