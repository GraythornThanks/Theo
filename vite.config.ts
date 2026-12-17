import fs from "node:fs";
import path from "node:path";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";

const pkgJson = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "package.json"), "utf8")
) as { version: string; androidVersionCode: number };

const APP_VERSION = pkgJson.version || "0.2.0";
const APP_VERSION_CODE = pkgJson.androidVersionCode;

export default defineConfig({
  base: "/",
  build: { outDir: process.env.CAPACITOR_BUILD === "1" ? "dist-android" : "dist" },
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
    __APP_VERSION_CODE__: JSON.stringify(APP_VERSION_CODE),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      disable: process.env.CAPACITOR_BUILD === "1",
      registerType: "autoUpdate",
      includeAssets: ["icon.svg", "apple-touch-icon.png", "pwa-192.png", "pwa-512.png", "pwa-maskable-512.png"],
      manifest: {
        name: "Theo",
        short_name: "Theo",
        description: "个人效率与私厨生活一体化工作台",
        theme_color: "#2BB7BA",
        background_color: "#F5F8FA",
        display: "standalone",
        orientation: "portrait-primary",
        start_url: "/",
        scope: "/",
        lang: "zh-CN",
        icons: [
          {
            src: "/pwa-192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "/pwa-512.png",
            sizes: "512x512",
            type: "image/png",
          },
          {
            src: "/pwa-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        globPatterns: ["**/*.{js,css,html,svg,png,ico}"],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//, /^\/downloads\//],
      },
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    port: 5173,
    fs: {
      deny: [
        ".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/data/**", "**/*.db*",
        "**/server/**", "**/screenshot/**", "**/liwa-kitchen/**",
      ],
    },
    proxy: {
      "/api": {
        target: "http://127.0.0.1:3001",
        changeOrigin: true,
      },
    },
  },
  test: {
    include: ["src/**/*.{test,spec}.{ts,tsx}", "tests/**/*.{test,spec}.{ts,tsx}"],
    exclude: ["node_modules", "dist", "liwa-kitchen/**", "e2e/**", "server/**"],
  },
});
