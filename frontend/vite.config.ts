import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  base: "/interior-design-platform/",
  plugins: [react(), tailwindcss()],
  server: {
    // Сервер NestJS (backend, порт 3000)
    proxy: { "/api": "http://127.0.0.1:3000" },
  },
});
