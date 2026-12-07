import { defineConfig } from "vitest/config";

export default defineConfig({
  base: "/herd-btc-desk/",
  build: {
    rollupOptions: {
      input: {
        desk: "index.html",
        backtest: "backtest.html",
        lab: "lab.html",
      },
    },
  },
  test: {
    environment: "node",
    include: ["test/**/*.test.ts"],
  },
});
