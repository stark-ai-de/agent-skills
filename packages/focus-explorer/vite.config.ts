import { fileURLToPath } from "node:url";
import solid from "@solidjs/vite-plugin";
import { defineConfig } from "vite";
import { layoutDiagram } from "./tooling/auto-layout.ts";

export default defineConfig(async () => ({
  base: "/explorer/",
  plugins: [solid()],
  define: {
    __FOCUS_AUTO_LAYOUT__: JSON.stringify({
      RIGHT: await layoutDiagram(),
      DOWN: await layoutDiagram(undefined, "DOWN"),
    }),
  },
  optimizeDeps: { exclude: ["@ui-sdk/core"] },
  build: {
    rollupOptions: {
      input: {
        explorer: fileURLToPath(new URL("index.html", import.meta.url)),
        workbench: fileURLToPath(new URL("workbench.html", import.meta.url)),
      },
    },
  },
}));
