import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base "./" so the bundle loads from file:// inside the Electron shell.
export default defineConfig({
  base: "./",
  plugins: [react()],
  build: { outDir: "dist", target: "es2022" },
  server: { port: 5199 },
});
