import { readFileSync } from "node:fs";
import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// 版本号单一来源：src-tauri/tauri.conf.json；package.json 与 Cargo.toml 必须同步，否则拒绝构建。
const version: string = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8")).version;
const pkgVersion: string = JSON.parse(readFileSync("package.json", "utf8")).version;
const cargoVersion = readFileSync("src-tauri/Cargo.toml", "utf8").match(/^version\s*=\s*"([^"]+)"/m)?.[1];
if (pkgVersion !== version || cargoVersion !== version) {
  throw new Error(
    `版本号不一致：tauri.conf.json=${version}，package.json=${pkgVersion}，Cargo.toml=${cargoVersion}`,
  );
}

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve("src"),
    },
  },
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
  },
  build: {
    target: "chrome110",
    minify: "esbuild",
  },
});
