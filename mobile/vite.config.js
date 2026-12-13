import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The mobile build is a plain web app, so it ships as normal chunks (no
// single-file plugin, no Electron file:// constraints). It is served over
// HTTPS, which is what the microphone and the speech engine need.
export default defineConfig({
  plugins: [react()],
  base: "./",
  publicDir: "public",
  server: {
    host: "0.0.0.0",
    port: 3000,
    strictPort: true,
  },
  preview: {
    host: "0.0.0.0",
    port: 3000,
    strictPort: true,
  },
});
