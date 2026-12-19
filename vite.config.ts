import { jsxLocPlugin } from "@builder.io/vite-plugin-jsx-loc";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { defineConfig } from "vite";

// =============================================================================
// vite.config.ts — Manus-független
// (A korábbi `vite-plugin-manus-runtime` és `Manus Debug Collector` eltávolítva
// a Manus-leválasztás keretében — lásd LOCAL_DEV.md és V11.13 commit.)
// =============================================================================

export default defineConfig({
  plugins: [react(), tailwindcss(), jsxLocPlugin()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
      "@shared": path.resolve(import.meta.dirname, "shared"),
      "@assets": path.resolve(import.meta.dirname, "attached_assets"),
    },
  },
  envDir: path.resolve(import.meta.dirname),
  root: path.resolve(import.meta.dirname, "client"),
  publicDir: path.resolve(import.meta.dirname, "client", "public"),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
  },
  server: {
    host: true,
    allowedHosts: ["localhost", "127.0.0.1"],
    fs: {
      strict: true,
      // A jogvédett szabvány-PDF-ek és a kinyert szövegük dev módban se legyen
      // elérhető a Vite /@fs/ útvonalán, belépés nélkül.
      deny: ["**/.*", "**/data/standards-pdf/**", "**/ingestion/preview/**"],
    },
  },
});
