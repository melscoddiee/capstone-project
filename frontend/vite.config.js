import { defineConfig, loadEnv } from "vite"
import react from "@vitejs/plugin-react"

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "")
  const apiProxyTarget = env.API_PROXY_TARGET || "http://localhost:8000"
  const n8nProxyTarget = env.N8N_PROXY_TARGET || "http://localhost:5678"
  const usePolling = env.VITE_DEV_USE_POLLING === "true"

  return {
    plugins: [react()],
    server: {
      host: true,
      proxy: {
        "/api": {
          target: apiProxyTarget,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api/, ""),
        },
        "/n8n": {
          target: n8nProxyTarget,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/n8n/, ""),
        },
      },
      watch: {
        // Docker Desktop's native file events are enough on macOS. Polling the
        // whole bind mount indefinitely can exhaust its file-sharing handles.
        // Keep polling available as an explicit fallback for other hosts.
        usePolling,
        ignored: ["**/node_modules/**", "**/.git/**"],
      },
    },
  }
})
