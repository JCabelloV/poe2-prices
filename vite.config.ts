import { defineConfig } from "vite";

export default defineConfig({
  root: "src",
  clearScreen: false, // deja ver los errores de Rust en `npm run tauri dev`
  server: { port: 1420, strictPort: true },
  build: { outDir: "../dist", emptyOutDir: true, target: "safari18" },
});
