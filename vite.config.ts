import path from "node:path";
import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

/** Opens the API connection while the bundle downloads, so the first request does not wait for it. */
function preconnectApi(): Plugin {
  let apiOrigin: string | null = null;
  return {
    name: "miqwad:preconnect-api",
    configResolved({ mode, envDir, root }) {
      const url = loadEnv(mode, envDir || root).VITE_API_BASE_URL ?? "";
      // Relative (dev proxy) means same origin: nothing to open.
      apiOrigin = /^https?:/.test(url) ? new URL(url).origin : null;
    },
    transformIndexHtml: () =>
      apiOrigin
        ? [
            {
              tag: "link",
              attrs: { rel: "preconnect", href: apiOrigin, crossorigin: true },
              injectTo: "head-prepend",
            },
          ]
        : [],
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), preconnectApi()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          // Split from the app code so a release does not make users download them again.
          groups: [
            {
              name: "vendor",
              test: /node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom|@tanstack|@reduxjs|redux|react-redux|reselect|immer|axios|i18next|react-i18next|tailwind-merge)[\\/]/,
              priority: 2,
            },
            {
              name: "translations",
              test: /src[\\/](app|modules[\\/][^\\/]+)[\\/](i18n|dealerI18n|adminI18n)\.ts$/,
              priority: 1,
            },
          ],
        },
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@app": path.resolve(__dirname, "./src/app"),
      "@modules": path.resolve(__dirname, "./src/modules"),
      "@shared": path.resolve(__dirname, "./src/shared"),
      "@styles": path.resolve(__dirname, "./src/styles"),
    },
  },
  server: {
    port: 5173,
    host: true,
    allowedHosts: [
      'miqwad-frontend.onrender.com' // رابط موقعك على ريندر
    ],
    proxy: {
      // TEMPORARY (dev only): bypasses the backend's missing CORS headers.
      // Remove once the backend enables CORS for the dev origin.
      // See BACKEND_API_REQUIREMENTS.md → CORS gap.
      "/api": {
        target: "https://miqwad-test.runasp.net",
        changeOrigin: true,
        secure: false,
      },
      // `/phone/login` lives outside the `/api` prefix on the backend
      // (confirmed in Swagger) — proxy it separately so the dev origin
      // stays same-origin like every other auth call.
      "/phone": {
        target: "https://miqwad-test.runasp.net",
        changeOrigin: true,
        secure: false,
      },
    },
  },
});
