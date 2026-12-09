import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5174,
    // 開發時把 /api 轉給後端（Docker 開發環境由 API_URL 指到 api 容器）
    proxy: { '/api': { target: process.env.API_URL ?? 'http://localhost:4200', changeOrigin: true } },
    // Docker 掛載 Windows／macOS 資料夾時收不到檔案變更通知，改用輪詢
    watch: process.env.DOCKER_POLL ? { usePolling: true, interval: 300 } : undefined,
  },
  css: { preprocessorOptions: { scss: { quietDeps: true, silenceDeprecations: ['import', 'global-builtin', 'color-functions', 'mixed-decls', 'if-function'] } } },
  build: { chunkSizeWarningLimit: 900 },
})
