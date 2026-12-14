import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
// @ts-expect-error type error without @types/node package
import process from "node:process";
const host = process.env.TAURI_DEV_HOST;

// https://vite.dev/config/
export default defineConfig(() => ({
  plugins: [react()],

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. tell Vite to ignore watching `src-tauri`
      ignored: ["**/src-tauri/**"],
    },
  },

  // Build optimizations for smaller bundle and lower memory
  build: {
    // Use default minifier (rolldown/oxc in Vite 6+)
    cssMinify: true,
    // Reduce chunk size for better caching and memory
    chunkSizeWarningLimit: 500,
    rollupOptions: {
      output: {
        // Split vendor chunks for better caching
        manualChunks(id: string) {
          if (id.includes("node_modules")) {
            if (id.includes("react")) return "vendor";
            if (id.includes("lucide-react") || id.includes("framer-motion")) return "ui";
            if (id.includes("@tauri-apps")) return "tauri";
            return "vendor";
          }
        },
      },
    },
    // Disable sourcemaps in production for smaller size
    sourcemap: false,
    // Reduce CSS size
    cssCodeSplit: true,
  },

  // Optimize dependencies
  optimizeDeps: {
    include: ["react", "react-dom", "lucide-react", "framer-motion"],
  },
}));
