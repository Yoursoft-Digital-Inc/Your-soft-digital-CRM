import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { fileURLToPath } from "node:url";

const configDir = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig(() => ({
  server: {
    host: "::",
    port: 8080,

    // Add this proxy section 👇👇👇
    proxy: {
      "/api": {
        target: "http://localhost:3000", // your backend
        changeOrigin: true,
        secure: false,
      },
    },

    allowedHosts: [
      "63e2a783-f40f-4008-b9fb-51a1239414b4-00-10gdgnkdug5zu.worf.replit.dev",
      "localhost",
      "127.0.0.1",
    ],
  },

  plugins: [react()],

  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          if (/node_modules\/(react|react-dom|react-router|react-router-dom)\//.test(id)) return "vendor-react";
          if (id.includes("@tanstack")) return "vendor-query";
          if (id.includes("@radix-ui")) return "vendor-ui";
          if (id.includes("framer-motion")) return "vendor-motion";
          if (id.includes("lucide-react")) return "vendor-icons";
          if (id.includes("axios")) return "vendor-http";
          if (id.includes("date-fns")) return "vendor-date";
          return undefined;
        },
      },
    },
  },

  resolve: {
    alias: [
      { find: "zod", replacement: path.resolve(configDir, "./node_modules/zod") },
      { find: /^@contracts\/(.+)$/, replacement: path.resolve(configDir, "../packages/contracts/$1.ts") },
      { find: "@contracts", replacement: path.resolve(configDir, "../packages/contracts/index.ts") },
      { find: "@", replacement: path.resolve(configDir, "./src") },
    ],
  },
}));
